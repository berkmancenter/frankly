# Test Harness

Loads test specs from YAML and sets up the environment they define in a local Firebase Auth emulator.

## Setup
Requires Node 22, pnpm, and Firebase CLI.

```sh
pnpm install
```

## Run a spec

1. Start the Auth emulator and leave it running:

   ```sh
   pnpm harness:up
   ```

2. In a second terminal, run a spec:

   ```sh
   pnpm harness:run three-users
   ```
3. Press Ctrl-C in the first terminal to stop the emulator and clear its emulated data


## Checks

Run either one at any time. Neither needs the emulator.

- `pnpm test`: run the loader tests
- `pnpm typecheck`: check types
