# Foreground service declarations (Play Console)

Ready to paste into Play Console → App content → Foreground service
declarations. Two services exist in the merged manifest. The manifest
does **not** change in this tanda: the census (PREPARACION-PLAY-STORE
§3, §10.1) treats the `specialUse` subtype as a real review risk, so
the declarations are prepared in full and the type change is **not**
made until submission day, with the plan B below evaluated.

## 1. NidoP2PService — type `connectedDevice`

- **Where:** `modules/nido-p2p/android/src/main/AndroidManifest.xml`
  (`android:foregroundServiceType="connectedDevice"`, `exported=false`),
  permission `FOREGROUND_SERVICE_CONNECTED_DEVICE` (census:
  `scripts/permissions-census.json`).
- **Functionality (console text):** «NIDO messages listens for and
  keeps connections with the devices of the contacts the user has
  paired with, over Bluetooth and the local Wi-Fi network, so
  messages can arrive while the app is in the background. A message
  that cannot go directly can travel sealed through a mutual paired
  contact's phone, which stores it without being able to read it.
  The user pairs each contact explicitly by code and the service
  talks only to paired contacts' devices. It starts the first time
  the user opens NIDO messages and accepts its terms, shows an
  ongoing notice ("NIDO messages — Ready to receive messages from
  your contacts") while it runs, and stops when the user deletes all
  of the app's data, force-stops or uninstalls the app; after a
  phone restart it stays off until the user opens NIDO messages
  again.»
- **Accuracy note (auditoría de la 0.1.143):** the earlier text said
  the service "stops when the user turns NIDO messages off". There is
  no such switch in the app: by design the listener stays up while
  the process lives, so messages keep arriving (`NidoScreen.tsx`,
  cleanup of the link effect: closing the screen only stops
  discovery). The service stops only through `NidoP2PModule`
  `shutdown` (delete all data, `src/p2p/messenger.ts` destroy) or the
  unused `stopServer`, and a system restart with no intent stops it
  (`NidoP2PService.onStartCommand`). The console text above says
  exactly that.
- **User impact if not run in the foreground:** Android kills the
  listener in the background; paired messages silently never arrive
  and NIDO messages look broken.
- **Why foreground, not another API:** a persistent listening socket
  on a user-enabled connection is exactly the `connectedDevice` case;
  WorkManager cannot hold a Bluetooth/LAN connection open.

## 2. AnswerKeepAliveService — type `specialUse`

- **Where:** `modules/download-wake-lock/android/src/main/AndroidManifest.xml`
  (`android:foregroundServiceType="specialUse"`, `exported=false`),
  with the subtype property declared in the manifest itself:
  *«Finishes an answer the on-device AI model is writing while the
  user is in another app; stops when the answer ends.»*
  Permission `FOREGROUND_SERVICE_SPECIAL_USE` (census).
- **Functionality (console text):** «NIDO generates AI answers fully
  on the device. A long answer on a modest phone can take minutes.
  When the user switches to another app mid-answer, this service keeps
  the already-running generation alive until the answer completes,
  showing a persistent notification ("NIDO is answering…"). It starts
  only when an answer is in progress, never on its own, and stops the
  moment the answer ends.»
- **User impact if not run in the foreground:** the answer the user is
  waiting for is killed mid-sentence when they leave the app; the chat
  is left with a truncated reply (the app marks it as interrupted).
- **Why foreground, not another API:** the work is already running and
  user-awaited; deferring it (WorkManager) would restart or lose the
  generation. No other foreground type fits: it is not media, not a
  call, not a device connection.

### Demo videos (to record on submission day)

The census asks for one short screen recording per service:
1. Start a long answer, switch to another app, show the persistent
   notification, return and show the completed answer.
2. Pair two phones, background the app on one, send a message from the
   other, show it arriving with the relay notification visible.

### Plan B for `specialUse` (evaluated, not adopted)

`shortService` (Android 14+) caps a foreground service at about
3 minutes before the system stops it and calls the timeout callback.
Evaluation against this use case: answer generation on the modest
phones NIDO targets can exceed 3 minutes for long answers, so
`shortService` alone would cut exactly the answers the service exists
to finish. It remains viable as a partial fallback (finish-or-save
draft on timeout — the app already persists an in-progress draft and
marks interrupted answers honestly) combined with an expedited
WorkManager job for the remainder, at the cost of a possible restart
of the generation. **House recommendation:** submit `specialUse` with
the declaration and video above; keep this plan B documented in case
review rejects the subtype. No manifest change is made in advance:
changing the type blind, without the console conversation, risks the
function for no proven gain (census §10.1).
