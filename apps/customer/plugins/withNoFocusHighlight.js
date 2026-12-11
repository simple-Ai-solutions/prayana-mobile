// Expo config plugin: turn off Android's default focus highlight.
//
// When the app opens before the screen has been touched (from a link or a
// notification, or right after boot), Android is not yet in touch mode and
// draws a grey rectangle over the first focusable view. On our round header
// buttons that showed as a grey square behind the back arrow. Touch users
// never need it; screen readers use their own focus outline, so this doesn't
// affect TalkBack. Runs during `expo prebuild`, so it survives regeneration.
const { withAndroidStyles, AndroidConfig } = require('@expo/config-plugins');

module.exports = function withNoFocusHighlight(config) {
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:defaultFocusHighlightEnabled',
      value: 'false',
      targetApi: '26',
    });
    return cfg;
  });
};
