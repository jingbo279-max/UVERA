---
slug: app-permissions-disclosure
lang: zh
doc_no: 8
title: "Uvera应用权限说明"
source: "08_应用权限说明_中文版.docx"
---

应用权限请求

UGHF Technology Inc. | uvera.ai

360 W. 253rd St., Bronx, NY 10471

Uvera 平台是UGHF Technology公司所创建并拥有。

本文件说明Uvera移动应用程序请求的设备权限。

# 第一条 Android权限

|  |  |  |  |
|:--:|:--:|:--:|:--:|
| **权限** | **系统名称** | **用途** | **请求时机** |
| 相机 | CAMERA | 拍摄照片/视频用于AI生成和直播 | 首次使用相机时 |
| 照片/视频 | READ_MEDIA_IMAGES/VIDEO | 导入媒体用于AI、Remix、发布 | 首次导入媒体时 |
| 音频 | READ_MEDIA_AUDIO | 导入音频用于Remix编辑器、AI音乐 | 首次导入音频时 |
| 麦克风 | RECORD_AUDIO | 直播、语音输入、AI创作 | 首次录音时 |
| 存储 | WRITE_EXTERNAL_STORAGE | 保存内容、导出（Android 12及以下） | 首次保存时 |
| 通知 | POST_NOTIFICATIONS | 生成完成、直播提醒（Android 13+） | 首次启动时 |
| 网络 | INTERNET | 全部平台功能 | 自动授予 |

# 第二条 iOS权限

|  |  |  |  |
|:--:|:--:|:--:|:--:|
| **权限** | **标识** | **用途** | **时机** |
| 相机 | NSCameraUsageDescription | AI生成、直播 | 首次使用相机时 |
| 相册 | NSPhotoLibraryUsageDescription | 导入/保存媒体 | 首次访问时 |
| 麦克风 | NSMicrophoneUsageDescription | 直播、音频录制 | 首次录音时 |
| 跟踪 | NSUserTrackingUsageDescription | 服务效果衡量（可选） | 首次启动(iOS 14.5+) |
| 通知 | User Notifications | 提醒、消息 | 首次启动 |

# 第三条 剪贴板访问

平台仅在您明确使用剪贴板相关功能时（如复制内容URL、粘贴提示词）读取或写入系统剪贴板。iOS 14+在剪贴板被访问时显示系统通知；此情况是透明的，仅在您操作时发生。我们不在后台程序性监控剪贴板。

# 第四条 第三方SDK

|                    |            |                    |          |
|:------------------:|:----------:|:------------------:|:--------:|
|      **SDK**       | **提供商** |      **权限**      | **用途** |
|     Stripe SDK     |   Stripe   |        网络        |   支付   |
|     Google登录     |   Google   |        网络        |   认证   |
|     Apple登录      |   Apple    |        网络        |   认证   |
|  Google Analytics  |   Google   |    网络、匿名ID    |   分析   |
| Firebase Messaging |   Google   |   网络、推送令牌   | 推送通知 |
|    AWS IVS SDK     |    AWS     | 网络、相机、麦克风 |   直播   |

# 第五条 Apple App Store隐私标签映射

Apple App Store的“App隐私”部分涉及以下与平台对应的数据类型：

|  |  |  |  |
|:--:|:--:|:--:|:--:|
| **数据类型** | **是否收集** | **关联用户** | **用于跟踪** |
| 联系信息（邮箱） | 是 | 是 | 否 |
| 用户内容（照片、音频、视频、文本） | 是 | 是 | 否 |
| 标识符（用户ID、设备ID） | 是 | 是 | 否 |
| 使用数据 | 是 | 是 | 否 |
| 诊断（崩溃、性能） | 是 | 否（匿名化） | 否 |
| 购买 | 是 | 是 | 否 |
| 浏览历史 | 否（不收集） | 不适用 | 不适用 |
| 联系人、精确位置、健康、金融、敏感信息、搜索历史 | 否 | 不适用 | 不适用 |

# 第六条 权限管理

Android：设置 > 应用 > Uvera > 权限。iOS：设置 > Uvera。

# 第七条 说明

权限仅在需要时请求。撤销权限仅影响特定功能。我们不访问通讯录、通话记录、短信或精确GPS定位。权限随应用版本更新。最后更新：2026年5月8日。
