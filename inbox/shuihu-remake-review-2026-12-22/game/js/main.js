/* 启动入口 */
(function boot() {
  const saved = Save.load();
  if (saved) {
    Sound.setMusicOn(!!saved.music);
    Sound.setSfxOn(!!saved.sfx);
  }
  UI.go('title');
})();
