"""Backward-compatible CLI entrypoint for running the headless worker directly."""

from rmserver.network.worker import run_worker

if __name__ == "__main__":
    run_worker()
