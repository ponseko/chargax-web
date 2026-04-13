import asyncio
import os
import pickle
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

import numpy as np
from chargax_run_maxcharge import RUNS_DIR, execute_and_save_run
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

run_queue = asyncio.Queue()
active_run = None


class RunRequest(BaseModel):
    identifier: Optional[str] = None
    config: Optional[Dict[str, Any]] = None
    station_layout: Optional[Dict[str, Any]] = None


async def run_worker():
    global active_run
    while True:
        req = await run_queue.get()
        active_run = req.identifier
        try:
            # execute_and_save_run is a synchronous function
            await asyncio.to_thread(
                execute_and_save_run, req.identifier, req.config, req.station_layout
            )
        except Exception as e:
            print(f"Error executing run {req.identifier}: {e}")
        finally:
            active_run = None
            run_queue.task_done()


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_task = asyncio.create_task(run_worker())
    yield
    worker_task.cancel()


app = FastAPI(lifespan=lifespan)


@app.get("/api/runs")
def list_runs():
    """List all completed runs in the runs directory."""
    if not os.path.exists(RUNS_DIR):
        return {"runs": []}

    files = []
    for file in os.listdir(RUNS_DIR):
        if file.endswith(".pkl"):
            filepath = os.path.join(RUNS_DIR, file)
            files.append(
                {
                    "filename": file,
                    "size_bytes": os.path.getsize(filepath),
                    "created_at": os.path.getctime(filepath),
                }
            )

    files.sort(key=lambda x: x["created_at"], reverse=True)
    return {"runs": files}


@app.get("/api/runs/{filename}")
def get_run_details(filename: str):
    """Get the details of a specific run."""
    if not filename.endswith(".pkl"):
        raise HTTPException(status_code=400, detail="Invalid run format.")

    filepath = os.path.join(RUNS_DIR, filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Run not found.")

    with open(filepath, "rb") as f:
        states = pickle.load(f)

    try:
        # Extract the profit array [repetitions, timesteps]
        profit = np.array(states.env_state.profit)

        return {
            "filename": filename,
            "profit": profit.tolist(),
            "repetitions": profit.shape[0] if len(profit.shape) > 0 else 0,
            "timesteps": profit.shape[1] if len(profit.shape) > 1 else 0,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to extract data: {str(e)}")


@app.post("/api/run_maxcharge")
async def start_run(req: RunRequest):
    """Start or queue a chargax maxcharge run."""
    is_worker_free = active_run is None and run_queue.empty()
    queued_count = run_queue.qsize()

    await run_queue.put(req)

    if is_worker_free:
        return {
            "status": "started",
            "message": "The run is executing in the background and will be saved to the runs folder upon completion.",
            "queue_position": 0,
        }
    else:
        return {
            "status": "queued",
            "message": f"Run queued. There are {queued_count} run(s) ahead of this one.",
            "queue_position": queued_count + 1,
            "currently_running": active_run,
        }
