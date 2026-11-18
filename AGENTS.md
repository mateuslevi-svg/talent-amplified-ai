# Architecture rules

- Configure Deno npm dependency resolution in the root `deno.json` with automatic installation so Edge Function checks resolve pinned npm imports independently of frontend dependencies.