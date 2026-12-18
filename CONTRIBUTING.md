# Contributing to Ciberforge

Thanks for your interest in contributing! This guide outlines the standards and workflows we follow to keep the codebase healthy and consistent.

## Branch Model

- **main** contains production-ready code.
- **develop** (optional) aggregates features before release.
- Create feature branches from `main` (or `develop`, if used) using the naming pattern:
  - `feature/<ticket-or-description>`
  - `fix/<ticket-or-description>`
  - `chore/<ticket-or-description>`
- Keep branches focused on a single coherent change.

## Commit Style

We encourage Conventional Commits:

```text
type(scope?): short description

body (optional)

footer (optional)
```

Examples:

- `feat(workflows): add lead welcome sequence`
- `fix(api): guard against null stage id`
- `chore(ci): add lint step`

## Pull Request Checklist

1. Ensure `pnpm lint` and `pnpm test` pass locally.
2. Include relevant tests, fixtures, or documentation updates.
3. Provide context in the PR description: problem, solution, screenshots (if UI), and testing notes.
4. Request review from at least one other contributor.

## Adding a New Module (API)

1. Generate module scaffolding inside `apps/api/src/modules/<module-name>`.
2. Create:
   - `*.service.ts` with business logic (prefer Prisma services and DTO parsing).
   - `*.router.ts` exporting a `create<Module>Router` factory returning a tRPC router.
   - `*.dto.ts` or Zod schemas within `dto/` folder.
3. Register the module in `apps/api/src/modules/<module-name>/<module-name>.module.ts` and add it to `apps/api/src/app.module.ts`.
4. Inject the service into `apps/api/src/trpc/trpc.service.ts` and merge the router into the app router.
5. Add integration/unit tests under `apps/api/test/`.

## Updating the Prisma Schema

1. Modify `apps/api/prisma/schema.prisma`.
2. Validate locally:

   ```bash
   pnpm --filter @flowforge/api exec prisma validate
   ```

3. Create a migration with a descriptive name:

   ```bash
   pnpm --filter @flowforge/api exec prisma migrate dev --name <change-name>
   ```

4. Review generated SQL under `apps/api/prisma/migrations/`.
5. Update seed data if required (`apps/api/prisma/seed.ts`).
6. Run the seed to confirm:

   ```bash
   pnpm --filter @flowforge/api db:seed
   ```

7. Commit schema, migration, and seed updates together.

## Coding Standards

- TypeScript strict mode; avoid `any` unless justified.
- Prefer functional tRPC routers; avoid Nest controllers.
- Keep shared logic in `packages/` where practical.
- Document complex logic with concise comments.

## Testing & QA

- Add unit/integration tests where applicable.
- For Temporal workflows, include workflow/activity tests where possible.
- For UI changes, add Storybook stories (if/when introduced) or screenshot diffs.

## Tooling

- Use the provided `.editorconfig` and `.nvmrc` to ensure consistent formatting and Node version.
- Run `pnpm run lint` before pushing.
- Run `pnpm run build` on significant changes to confirm the pipeline passes.

Thanks again for helping improve Ciberforge! 💙
