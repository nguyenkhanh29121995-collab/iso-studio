import { memo, useEffect, useState } from 'react';
import { Bell, ChevronDown, CloudOff, Command, Eye, Palette, Settings, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

export const TopBar = memo(function TopBar() {
  const [studioName, setStudioName] = useState('My API Lab');
  const openCommandPalette = () => document.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'k', metaKey: true, bubbles: true,
  }));

  useEffect(() => {
    let active = true;
    fetch('/api/me').then(response => response.json()).then(payload => {
      const displayName = payload?.user?.displayName || payload?.user?.username;
      if (active && displayName) setStudioName(`${String(displayName).split(/\s+/)[0]}'s API Lab`);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  return <>
    <motion.div className="topbar" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35 }}>
      <div className="logo">
        <span className="brand-mark"><Sparkles/></span>
        <span><b>API Studio</b><small>ENGINEERING WORKSPACE</small></span>
      </div>
      <span className="lockpill" id="modeBadge" title="Requests are sent by the browser, so CORS applies">browser mode</span>
      <button className="command-hint" type="button" title="Open command palette" onClick={openCommandPalette}>
        <Command/><span>Quick actions</span><kbd>⌘ K</kbd>
      </button>
      <div className="studio-identity" title="Your personal API workspace">
        <span className="identity-orbit"><i/></span>
        <span><small>PERSONAL SPACE</small><b>{studioName}</b></span>
      </div>
      <div className="spacer"/>
      <label className="toggle offline-toggle" id="offlineWrap" title="Return a simulated echo response instead of sending over the network">
        <CloudOff/><input type="checkbox" id="offline"/><span>Offline</span>
      </label>
      <div className="envbar">
        <div className="env-caption">Environment</div>
        <div className="method-picker env-picker" id="envPicker">
          <button className="method-button" id="envButton" type="button" aria-haspopup="listbox" aria-expanded={false}>
            <span className="env-live-dot"/><span id="envLabel">No environment</span><ChevronDown/>
          </button>
          <div className="method-menu" id="envMenu" role="listbox"/>
          <select className="method-native" id="envSel" aria-hidden={true} tabIndex={-1}/>
        </div>
        {/* V103: Quick Look — every variable in force, by scope */}
        <button className="iconbtn" id="envQuickLook" title="Quick Look: variables in force" aria-haspopup="dialog" aria-expanded={false}><Eye/></button>
        <button className="iconbtn" id="envEdit" title="Edit environment variables"><Settings/></button>
      </div>
      <div className="bell-wrap">
        <button className="iconbtn" id="bellBtn" title="Notifications"><Bell/></button>
        <span className="bell-badge" id="bellBadge" hidden>0</span>
        <div className="bell-menu" id="bellMenu" hidden/>
      </div>
      <button className="iconbtn" id="setBtn" title="Proxy settings"><Settings/></button>
      <div className="theme-wrap">
        <button className="iconbtn" id="themeBtn" title="Switch theme"><Palette/></button>
        <div className="theme-menu" id="themeMenu" hidden/>
      </div>
      <div className="acct-wrap">
        <button className="iconbtn acct-btn" id="acctBtn" title="Account"><span className="acct-avatar" id="acctAvatar">?</span></button>
        <div className="acct-menu" id="acctMenu" hidden/>
      </div>
    </motion.div>
    <div className="viewing-bar" id="viewingBar" hidden/>
  </>;
});
