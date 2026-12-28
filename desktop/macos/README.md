# Roxa for macOS

Double-click `Roxa.app` in the project folder. The app opens a native macOS
window and starts the local FastAPI and Next.js services when needed. Closing
the window stops only the services started by the app. Existing Roxa services
are reused. The existing `backend/roxa_local.db` is used for local data.

The local runtime requires the Python environment at `.venv` with the backend
requirements installed, Node.js, and the frontend dependencies and build.
Build the frontend with `npm run build` in `frontend` when its source changes.
The app uses the standalone build when available, or the local Next.js CLI.

Logs are written to `.roxa_logs/native.log`, `backend-native.log`, and
`frontend-native.log`. If startup fails, the window reports the error.
The optional local MLX provider must be running for model requests to use it.

The app host source is `desktop/macos/Roxa.swift`. After editing it, run
`desktop/macos/build-macos.sh` to compile for the current Mac and ad-hoc sign
the bundle. Xcode Command Line Tools are required to rebuild the host.
