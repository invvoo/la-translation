-- Rename "Mom" to "Jenny" in roles_config
UPDATE translation_system_settings
SET value = replace(
  replace(
    replace(value, '"name":"Mom"', '"name":"Jenny"'),
    'John or Mom as appropriate',
    'John or Jenny as appropriate'
  ),
  'default to Mom',
  'default to Jenny'
)
WHERE key = 'roles_config';
