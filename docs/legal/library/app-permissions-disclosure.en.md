---
slug: app-permissions-disclosure
lang: en
doc_no: 8
title: "Uvera App Permissions Disclosure"
source: "08_App_Permissions_Disclosure.docx"
---

Application Permission Requests

UGHF Technology Inc. | uvera.ai

360 W. 253rd St., Bronx, NY 10471

Uvera Platform is operated and owned by UGHF Technology Inc.

Device permissions requested by the Uvera mobile app.

# 1. Android Permissions

| **Permission** | **System** | **Purpose** | **When** |
|----|----|----|----|
| Camera | CAMERA | Photos/videos for AI gen and live streaming | First camera use |
| Photos/Videos | READ_MEDIA_IMAGES/VIDEO | Import media for AI, Remix, publishing | First import |
| Audio | READ_MEDIA_AUDIO | Import for Remix editor, AI music | First audio import |
| Microphone | RECORD_AUDIO | Live streaming, voice input, AI creation | First recording |
| Storage | WRITE_EXTERNAL_STORAGE | Save content, exports (Android 12-) | First save |
| Notifications | POST_NOTIFICATIONS | Generation alerts, live alerts (Android 13+) | First launch |
| Internet | INTERNET | All Platform functionality | Automatic |

# 2. iOS Permissions

| **Permission** | **Key** | **Purpose** | **When** |
|----|----|----|----|
| Camera | NSCameraUsageDescription | AI gen, live streaming | First camera use |
| Photos | NSPhotoLibraryUsageDescription | Import/save media | First access |
| Microphone | NSMicrophoneUsageDescription | Live streaming, audio recording | First recording |
| Tracking | NSUserTrackingUsageDescription | Service measurement (optional) | First launch (iOS 14.5+) |
| Notifications | User Notifications | Alerts, messages | First launch |

# 3. Clipboard Access

The Platform may read or write to the system clipboard only when you explicitly use clipboard-related functions (copy content URL, paste a prompt). iOS 14+ displays a system notification when clipboard is accessed; this is transparent and only happens in response to your actions. We do not programmatically monitor the clipboard in the background.

# 4. Third-Party SDKs

| **SDK**            | **Provider** | **Permissions**       | **Purpose**        |
|--------------------|--------------|-----------------------|--------------------|
| Stripe SDK         | Stripe       | Internet              | Payments           |
| Google Sign-In     | Google       | Internet              | Auth               |
| Apple Sign-In      | Apple        | Internet              | Auth               |
| Google Analytics   | Google       | Internet, anon IDs    | Analytics          |
| Firebase Messaging | Google       | Internet, push token  | Push notifications |
| AWS IVS SDK        | AWS          | Internet, camera, mic | Live streaming     |

# 5. Apple App Store Privacy Label Mapping

For Apple App Store "App Privacy" section, the following data types correspond to our Platform:

| **Data Type** | **Collected** | **Linked to User** | **Used for Tracking** |
|----|----|----|----|
| Contact Info (email) | Yes | Yes | No |
| User Content (photos, audio, video, text) | Yes | Yes | No |
| Identifiers (user ID, device ID) | Yes | Yes | No |
| Usage Data | Yes | Yes | No |
| Diagnostics (crash, performance) | Yes | No (anonymized) | No |
| Purchases | Yes | Yes | No |
| Browsing History | No (not collected) | N/A | N/A |
| Contacts, Location (precise), Health, Financial, Sensitive Info, Search History | No | N/A | N/A |

# 6. Managing Permissions

Android: Settings > Apps > Uvera > Permissions. iOS: Settings > Uvera.

# 7. Notes

Permissions only when needed. Revoking limits specific features. We do not access contacts, call logs, SMS, or precise GPS. Updated with app versions. Last updated: May 8, 2026.
