import datetime
import os
import pickle
from typing import Optional

import jax
import jax.numpy as jnp
import jaxnasium as jym
from chargax import EVSE, Chargax, ChargingStation, StationSplitter, StationBattery
from chargax.baselines import MaxCharge
from dotenv import load_dotenv

WORKSPACE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
load_dotenv(os.path.join(WORKSPACE_ROOT, ".env"))

_runs_dir_env = os.environ.get("CHARGAX_RUNS_DIR", "runs")
if os.path.isabs(_runs_dir_env):
    RUNS_DIR = _runs_dir_env
else:
    RUNS_DIR = os.path.abspath(os.path.join(WORKSPACE_ROOT, _runs_dir_env))


def run_episode(seed, env: Chargax, agent, repetitions):
    def step(state_obs_and_key, _):
        state, obs, key = state_obs_and_key
        action_key, step_key, next_key = jax.random.split(key, 3)
        action, _ = agent.get_action(action_key, observation=obs)
        (obs, reward, _, done, info), state = env.step(step_key, state, action)
        return (state, obs, next_key), state

    def do_repetition(carry, key):
        reset_key, key = jax.random.split(key)
        obs, state = env.reset(reset_key)
        _, states = jax.lax.scan(
            step, (state, obs, key), length=env.max_episode_steps - 1
        )
        return carry, states

    keys = jax.random.split(seed, repetitions)
    _, states = jax.lax.scan(do_repetition, None, keys)
    return states


def build_station_from_dict(d: dict):
    """Recursively parses a dictionary and returns a StationNode (ChargingStation defaults)."""
    if not isinstance(d, dict):
        raise ValueError("Station node must be a dictionary")
    
    node_type = d.get("type")
    
    # Exclude 'type' and 'connections' so we can pass the rest as kwargs
    kwargs = {k: v for k, v in d.items() if k not in ("type", "connections")}
    
    if node_type == "ChargingStation":
        conn = [build_station_from_dict(c) for c in d.get("connections", [])]
        return ChargingStation(connections=conn, **kwargs)
    elif node_type == "StationSplitter":
        conn = [build_station_from_dict(c) for c in d.get("connections", [])]
        return StationSplitter(connections=conn, **kwargs)
    elif node_type == "EVSE":
        return EVSE(**kwargs)
    elif node_type == "StationBattery":
        return StationBattery(**kwargs)
    else:
        raise ValueError(f"Unknown or missing station node type: {node_type}")

def execute_and_save_run(
    identifier: Optional[str] = None, config: Optional[dict] = None, station_layout: Optional[dict] = None
):
    config = config or {}

    # Ensure runs directory exists
    os.makedirs(RUNS_DIR, exist_ok=True)

    # Run setup
    if station_layout:
        station = build_station_from_dict(station_layout)
    else:
        station = ChargingStation.init_default_station()

    env = Chargax(station=station, **config)
    env = jym.LogWrapper(env)
    agent = MaxCharge(env, battery_schedule="none")

    seed = jax.random.PRNGKey(0)
    repetitions = 10

    # Execute
    print(f"Starting run for identifier: {identifier}")
    states = run_episode(seed, env, agent, repetitions=repetitions)
    print("Run completed, saving results.")

    # Create filename
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    file_prefix = f"{timestamp}"
    if identifier:
        file_prefix += f"_{identifier}"

    filename = f"{file_prefix}.pkl"
    filepath = os.path.join(RUNS_DIR, filename)

    # Save the states
    with open(filepath, "wb") as f:
        pickle.dump(states, f)

    print(f"Saved run to {filepath}")


if __name__ == "__main__":
    execute_and_save_run("cli_test")
