// SPDX-License-Identifier: MIT

import { mountViewer } from "./mount.ts";

for (const el of document.querySelectorAll<HTMLElement>('[data-sorane-gov-xml-viewer="true"]')) {
  void mountViewer(el);
}
