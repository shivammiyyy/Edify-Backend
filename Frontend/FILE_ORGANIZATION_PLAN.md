# Frontend Professional File Arrangement Plan

## Goals
- Separate pages, features, shared UI, and infrastructure clearly.
- Keep each page small by splitting data, state, and presentational components.
- Make future UI upgrades faster without touching unrelated files.

## Target Structure

```text
src/
  app/
    App.tsx
    providers/
      ThemeProvider.tsx
      QueryProvider.tsx
    router/
      routes.tsx
  pages/
    landing/
      LandingPage.tsx
      components/
        HeroSection.tsx
        FeatureGrid.tsx
        InteractiveBook.tsx
        CtaBar.tsx
    workspace/
      WorkspacePage.tsx
      layout/
        WorkspaceShell.tsx
        WorkspaceHeader.tsx
        WorkspaceSidebar.tsx
      dashboard/
        DashboardPage.tsx
        components/
          MetricGrid.tsx
          RecentDocumentsCard.tsx
          AskAssistantCard.tsx
      chat/
        ChatPage.tsx
        components/
          Composer.tsx
          MessageList.tsx
          SourceCards.tsx
      documents/
        DocumentsPage.tsx
        components/
          FolderBrowser.tsx
          UploadDropzone.tsx
          TextIngestionForm.tsx
          DocumentsTable.tsx
          VersionHistoryPanel.tsx
      users/
        UserAdminPage.tsx
        components/
          UsersTable.tsx
          RoleSelect.tsx
      settings/
        SettingsPage.tsx
        components/
          ProfileCard.tsx
          AppearanceCard.tsx
          SecurityCard.tsx
  features/
    conversations/
      hooks/
        useConversations.ts
      services/
        conversations.api.ts
      types.ts
    documents/
      hooks/
        useDocuments.ts
      services/
        documents.api.ts
      types.ts
    users/
      hooks/
        useUsers.ts
      services/
        users.api.ts
      types.ts
  shared/
    ui/
      Button.tsx
      Card.tsx
      Input.tsx
      Modal.tsx
      Badge.tsx
      EmptyState.tsx
    layout/
      SectionHeader.tsx
      Panel.tsx
    art/
      GridBackground.tsx
      GlowOrbs.tsx
    hooks/
      useLocalStorage.ts
      useReducedMotion.ts
    utils/
      date.ts
      strings.ts
      theme.ts
    constants/
      colors.ts
      roles.ts
  assets/
    images/
    icons/
  styles/
    index.css
    tokens.css
    animations.css
  api/
    client.ts
    endpoints.ts
    types.ts
```

## Migration Steps (Safe, Incremental)
1. Create `src/pages` and move one page at a time with barrel exports to avoid large breakage.
2. Move workspace shell (`SearchPage`) into `pages/workspace/layout` first, then split chat internals.
3. Extract `DocumentPage` into independent components (`UploadDropzone`, `DocumentsTable`, `VersionHistoryPanel`).
4. Move reusable controls from `Commons/ui.tsx` into `shared/ui/*` single-file components.
5. Add `features/*` hooks to isolate API calls and side effects from JSX markup.
6. After each move, run `npm run build` and fix import paths before next step.

## Page Ownership Mapping
- Landing: only marketing/unauthenticated visuals and CTA.
- Workspace shell: navigation, top-level route/view switching.
- Dashboard: summary metrics and quick actions only.
- Chat: messaging lifecycle, streaming renderer, citations.
- Documents: folder/document CRUD and ingestion workflows.
- Users: role changes and account permission flows.
- Settings: profile and local preferences.

## Naming Rules
- Files: `PascalCase.tsx` for components, `camelCase.ts` for hooks/utils.
- One component per file for maintainability.
- Keep file length under ~250 lines; split when larger.
- Keep styles utility-first, with custom CSS only for complex art/animation.

## Why This Is Professional
- Predictable path per page and feature.
- Lower cognitive load for onboarding and debugging.
- Safer refactors with smaller files and clear boundaries.
- Better performance tuning by feature-level ownership.

