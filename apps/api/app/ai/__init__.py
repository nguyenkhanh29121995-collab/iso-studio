"""AI provider, conversation, automation, and activity-log facade."""
from .._legacy import (
    AI_PROVIDERS, AI_MODEL_MIGRATIONS, AI_SETTINGS_KEY,
    ai_settings_for, ai_save_settings, ai_custom_providers,
    ai_custom_providers_save, ai_sanitize_custom_provider,
    ai_provider_preset, ai_custom_provider_key, ai_fetch_remote_models,
    AI_CHAT_HISTORY_CAP, ai_conversation_title, ai_conversations_payload,
    ai_migrate_legacy_chat, ai_conversation_get, ai_conversation_save_messages,
    log_ai_activity, ai_automation_settings_for, ai_chat_request,
)

__all__ = [
    "AI_PROVIDERS", "AI_MODEL_MIGRATIONS", "AI_SETTINGS_KEY",
    "ai_settings_for", "ai_save_settings", "ai_custom_providers",
    "ai_custom_providers_save", "ai_sanitize_custom_provider",
    "ai_provider_preset", "ai_custom_provider_key", "ai_fetch_remote_models",
    "AI_CHAT_HISTORY_CAP", "ai_conversation_title", "ai_conversations_payload",
    "ai_migrate_legacy_chat", "ai_conversation_get",
    "ai_conversation_save_messages", "log_ai_activity",
    "ai_automation_settings_for", "ai_chat_request",
]
