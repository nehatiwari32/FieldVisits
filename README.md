# FieldVisits (React Native CLI)

An offline-first React Native app for field agents logging shop visits in areas with unreliable connectivity.

Visits are saved locally on the device immediately before any network call is attempted, survive app restarts, and sync automatically to a local stub endpoint with exponential-backoff retries when signal drops.

---

## Running the App

### Prerequisites
- Node.js `>= 22.11`
- React Native CLI environment:
  - **iOS (macOS):** Xcode + CocoaPods (`pod`)
  - **Android:** Android Studio + Android SDK + Emulator (or USB-debugging device)

### Quick Start (one command per platform after install)

```bash
npm install
```

**iOS Simulator:**
```bash
cd ios && pod install && cd .. && npm run ios
```

**Android Emulator:**
```bash
npm run android
```

### Running Tests & Checks
```bash
npm test
npx tsc --noEmit
npm run lint
```

---

## What Was Built

### Core Features
1. **Two Screens**
   - **Today's Visits (`src/screens/TodayVisitsScreen.tsx`):** Lists visits logged today (newest first), shows live counts (`logged`, `synced`, `queued`), and displays each visit's sync badge (`Saved on phone`, `Syncing...`, `Synced`, or `Sync failed · Retry`).
   - **Log a Visit (`src/screens/LogVisitScreen.tsx`):** Captures **Shop Name**, **Visit Outcome** (`Sale Made`, `Restock Needed`, `Follow-Up`, `Shop Closed`, `No Interest`), and a **Note**. Saving writes to local storage first and immediately returns to Today's Visits—never blocking the agent on network state.
2. **Local Persistence Across Restarts (`src/services/visitStorage.ts`)**
   - Uses `@react-native-async-storage/async-storage` to persist all visits on-device.
   - On startup, any visit stranded in `syncing` (e.g., if the OS killed the app mid-upload) is automatically reset to `pending` so nothing is ever lost.
3. **Offline Queue, Local Sync Stub & Retry (`src/services/syncEngine.ts`, `src/services/syncClient.ts`, `src/hooks/useFieldVisits.ts`)**
   - Monitors device connectivity with `@react-native-community/netinfo`.
   - Includes an in-app **Signal Simulator (`Auto` · `Offline` · `Flaky 50%`)** in the top banner so reviewers can test offline queuing, mid-flight 503 failures, exponential backoff (`2s -> 4s -> 8s -> 16s -> 30s` cap), automatic retry on signal recovery, and manual single-item or batch retries without changing host Wi-Fi.

### Stretch Features Included
- **Shop Front Photo (`react-native-image-picker`):** Agents can take a camera photo or pick a photo from the device library and preview it on the visit card.
- **Unit Tests (`__tests__/syncEngine.test.ts`, `__tests__/visitStorage.test.ts`, `__tests__/App.test.tsx`):** Covers local persistence, crash-recovery of stranded `syncing` visits, today-only filtering, exponential backoff timing, max auto-retry cap with manual override, targeted retry, and flaky/offline stub behavior.

---

## Testing Offline & Retry Behavior in the App
1. Tap **Offline** in the top `Signal` bar, then tap **+ Log a Visit** and save a visit.
2. Notice the visit appears immediately under **Today's Visits** with `"Saved on phone — waiting to sync"`.
3. Force-close and reopen the app—the visit is still there.
4. Switch `Signal` to **Flaky 50%** to watch failed uploads increment attempt counts and auto-retry with backoff (or tap **Retry** directly on a failed card).
5. Switch `Signal` back to **Auto**—all queued/failed visits sync automatically.

---

## One Thing I'd Change
- **Replace `AsyncStorage` with SQLite (`react-native-quick-sqlite` or WatermelonDB):** `AsyncStorage` rewrites the full JSON array on every visit state transition (`pending -> syncing -> synced`). That is simple and solid for a day's worth of visits (~50–100 items), but if an agent keeps months of history or attaches large base64/binary metadata, per-row SQLite updates and indexed date queries would avoid JSON serialization overhead and eliminate write amplification.

## What I'd Do Next
1. **Real Multipart Upload + Idempotency Keys:** Upload shop photos to object storage (e.g., S3 pre-signed URLs) separately from the JSON visit payload, and send the client-generated `visit.id` as an `Idempotency-Key` header so retries after a dropped response never create duplicate server records.
2. **Photo File Lifecycle:** Copy picked images into app-managed document storage before queuing (temporary picker cache files can be evicted by the OS before an offline visit syncs) and compress/resize before upload.
3. **Background Sync & History View:** Add OS background fetch/WorkManager scheduling for queued visits when the app is backgrounded, plus a past-days history filter and UI component tests using `@testing-library/react-native`.
