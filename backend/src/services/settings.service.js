import { ERROR_CODES } from '../constants/errorCodes.js';
import { withTransaction } from '../database/connection.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as settingsRepository from '../repositories/settings.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { SETTING_RULES } from '../validators/settings.validator.js';

export async function listSettings() {
  const settings = await settingsRepository.listAllSettings();
  return { settings };
}

export async function updateSettings({ items, actor, ipAddress, userAgent }) {
  const changes = [];

  await withTransaction(async (conn) => {
    for (const item of items) {
      const rule = SETTING_RULES[item.key];
      if (!rule) {
        throw ApiError.badRequest(
          `Unknown or non-editable setting key: ${item.key}.`,
          [{ field: item.key, message: 'Unsupported setting key.' }],
          ERROR_CODES.VALIDATION_ERROR
        );
      }

      const existing = await settingsRepository.findSettingByKeyForUpdate(item.key, conn);
      if (!existing) {
        throw ApiError.notFound(`Setting "${item.key}" was not found in system_settings.`);
      }

      const parsed = rule.safeParse(item.value);
      if (!parsed.success) {
        throw ApiError.badRequest(
          `Invalid value for setting "${item.key}".`,
          parsed.error.issues.map((i) => ({ field: item.key, message: i.message })),
          ERROR_CODES.VALIDATION_ERROR
        );
      }

      const previousValue = settingsRepository.parseSettingValue(existing.setting_value, existing.value_type);
      const serialized = settingsRepository.serializeSettingValue(parsed.data, existing.value_type);

      if (serialized !== existing.setting_value) {
        await settingsRepository.updateSettingValue(item.key, serialized, actor.id, conn);
        changes.push({
          key: item.key,
          oldValue: previousValue,
          newValue: parsed.data,
        });
      }
    }

    if (changes.length > 0) {
      await activityLogRepository.recordActivity(
        {
          actorId: actor.id,
          actorRole: actor.roleCode,
          action: 'SETTINGS_UPDATED',
          entityType: 'SETTING',
          description: `Updated ${changes.length} system setting(s): ${changes.map((c) => c.key).join(', ')}.`,
          metadata: { changes },
          ipAddress,
          userAgent,
        },
        conn
      );
    }
  });

  const updatedSettings = await settingsRepository.listAllSettings();
  return { settings: updatedSettings, changedCount: changes.length };
}
