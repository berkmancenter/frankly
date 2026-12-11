# Test Harness

Loads test specs from YAML and sets up the environment they define in a local Firebase Auth emulator.

## Harness Structure
| Folder | Holds | Answers |
|---|---|---|
| `definitions/` | YAML data | What should this run do? |
| `src/schema/` | zod shapes | What is valid YAML? |
| `src/actions/` | TypeScript functions | How is each step carried out? |

```mermaid
flowchart TD
    subgraph definitions["definitions/ (YAML)"]
        spec[Spec]
        bot[Bot]
        user[User]
        spec -->|lists| bot
        spec -->|lists| user
        bot -->|points to| user
    end

    definitions --> loader["loader.ts: parse"]
    loader --> runner["run-spec.ts"]
    runner -->|"1. create users"| auth[("Auth emulator")]
    runner -->|"2. run actions in order"| dispatch["actions/dispatch.ts"]
    dispatch --> auth
```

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
   pnpm harness:run four-users
   ```
3. Press Ctrl-C in the first terminal to stop the emulator and clear its emulated data


## Checks

Run either one at any time. Neither needs the emulator.

- `pnpm test`: run the loader tests
- `pnpm typecheck`: check types
