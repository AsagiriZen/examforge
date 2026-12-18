
      // BOOTSTRAP v3.2 MODULE
      // =====================================================================
      window.addEventListener('online', updateNetworkPill);
      window.addEventListener('offline', updateNetworkPill);
      updateNetworkPill();

      document.getElementById('fp-check-update-btn')?.addEventListener('click', triggerManualUpdateCheck);
      document.getElementById('fp-eye-saver-sidebar-btn')?.addEventListener('click', toggleEyeSaver);
      document.getElementById('cbt-eye-saver-btn')?.addEventListener('click', toggleEyeSaver);

      try {
        const isDarkTheme = (typeof getUserThemePref === 'function' ? getUserThemePref() : localStorage.getItem('examforge_theme')) === 'dark';
        const isNta = typeof isNtaInterfaceActive === 'function' && isNtaInterfaceActive();
        const manualDarkOff = localStorage.getItem(EYE_SAVER_MANUAL_DARK_OFF_KEY) === '1';
        if (!isNta && isDarkTheme && !manualDarkOff) {
          applyEyeSaverState(true, { autoDark: localStorage.getItem(EYE_SAVER_KEY) !== '1' || localStorage.getItem(EYE_SAVER_AUTO_DARK_KEY) === '1' });
        } else if (localStorage.getItem(EYE_SAVER_KEY) === '1') {
          applyEyeSaverState(true);
        }
      } catch {}

      loadJsonLayoutProfiles();
      injectBankMistakeVaultAndTagFilters();
      setTimeout(checkAndOfferCbtRecovery, 1400);
      if (window.lucide) lucide.createIcons();