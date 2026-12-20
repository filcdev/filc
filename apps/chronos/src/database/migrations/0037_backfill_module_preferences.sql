INSERT INTO "user_module_preferences" ("user_id", "module_id", "preferences", "created_at", "updated_at")
SELECT
	"user_id",
	'theme',
	jsonb_build_object(
		'colorScheme', "color_scheme",
		'theme', "theme",
		'siteThemeAcknowledged', "site_theme_acknowledged",
		'siteThemeEnabled', "site_theme_enabled"
	),
	"created_at",
	"updated_at"
FROM "user_preferences"
ON CONFLICT ("user_id", "module_id") DO NOTHING;--> statement-breakpoint
INSERT INTO "user_module_preferences" ("user_id", "module_id", "preferences", "created_at", "updated_at")
SELECT
	"user_id",
	'timetable',
	jsonb_build_object(
		'timetableView', "timetable_view",
		'timetableClassColors', "timetable_class_colors",
		'timetableGroupDisplay', "timetable_group_display",
		'timetableNowHighlight', "timetable_now_highlight"
	),
	"created_at",
	"updated_at"
FROM "user_preferences"
ON CONFLICT ("user_id", "module_id") DO NOTHING;--> statement-breakpoint
INSERT INTO "user_module_preferences" ("user_id", "module_id", "preferences", "created_at", "updated_at")
SELECT
	"user_id",
	'notifications',
	jsonb_build_object(
		'notificationPreferences', "notification_preferences"
	),
	"created_at",
	"updated_at"
FROM "user_preferences"
ON CONFLICT ("user_id", "module_id") DO NOTHING;
