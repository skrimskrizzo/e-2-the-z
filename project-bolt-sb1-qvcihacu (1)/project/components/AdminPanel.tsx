'use client';

import { useState, useEffect } from 'react';
import { supabase, Track, SiteSettings, TickerItem, SocialLink, HeaderButton, updateSiteSettings } from '@/lib/supabase';

type AdminPanelProps = {
  open: boolean;
  onClose: () => void;
  tracks: Track[];
  settings: SiteSettings | null;
  onTracksChanged: () => void;
  onSettingsChanged: () => void;
};

type Tab = 'tracks' | 'ticker' | 'social' | 'site';

export default function AdminPanel({
  open,
  onClose,
  tracks,
  settings,
  onTracksChanged,
  onSettingsChanged,
}: AdminPanelProps) {
  const [tab, setTab] = useState<Tab>('tracks');
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);

  // Local editable copies
  const [tickerItems, setTickerItems] = useState<TickerItem[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [siteName, setSiteName] = useState('');
  const [vipEndpoint, setVipEndpoint] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [headerButtons, setHeaderButtons] = useState<HeaderButton[]>([]);

  useEffect(() => {
    if (settings) {
      setTickerItems(settings.ticker_items || []);
      setSocialLinks(settings.social_links || []);
      setSiteName(settings.site_name || '');
      setVipEndpoint(settings.vip_formspree_endpoint || '');
      setLogoUrl(settings.logo_url || '');
      setHeaderButtons(settings.header_buttons || []);
    }
  }, [settings]);

  const flashMsg = (msg: string) => {
    setAdminMsg(msg);
    setTimeout(() => setAdminMsg(null), 2500);
  };

  // ---------- TRACK CRUD ----------
  const startEdit = (track: Track) => {
    setEditingTrack({ ...track });
    setIsAddingNew(false);
  };

  const startAddNew = () => {
    setEditingTrack({
      id: 'NEW_' + Date.now(),
      title: '',
      type: 'audio',
      meta: '',
      src: '',
      tags: '',
      vip: false,
      artist: '',
      album_art: '',
      video_url: '',
    });
    setIsAddingNew(true);
  };

  const saveTrack = async () => {
    if (!editingTrack) return;
    setSaving(true);
    if (isAddingNew) {
      const { error } = await supabase.from('tracks').insert(editingTrack);
      if (error) flashMsg('INSERT FAILED: ' + error.message);
      else flashMsg('TRACK ADDED');
    } else {
      const { error } = await supabase.from('tracks').update(editingTrack).eq('id', editingTrack.id);
      if (error) flashMsg('UPDATE FAILED: ' + error.message);
      else flashMsg('TRACK SAVED');
    }
    setSaving(false);
    setEditingTrack(null);
    setIsAddingNew(false);
    onTracksChanged();
  };

  const deleteTrack = async (id: string) => {
    if (!confirm('Permanently delete this track from the vault?')) return;
    setSaving(true);
    const { error } = await supabase.from('tracks').delete().eq('id', id);
    if (error) flashMsg('DELETE FAILED: ' + error.message);
    else flashMsg('TRACK DELETED');
    setSaving(false);
    onTracksChanged();
  };

  const updateField = (field: keyof Track, value: string | boolean) => {
    if (!editingTrack) return;
    setEditingTrack({ ...editingTrack, [field]: value });
  };

  // ---------- TICKER ----------
  const updateTickerItem = (index: number, field: keyof TickerItem, value: string) => {
    const updated = [...tickerItems];
    updated[index] = { ...updated[index], [field]: value } as TickerItem;
    setTickerItems(updated);
  };

  const addTickerItem = () => {
    setTickerItems([...tickerItems, { text: 'NEW MESSAGE', color: 'green' }]);
  };

  const removeTickerItem = (index: number) => {
    setTickerItems(tickerItems.filter((_, i) => i !== index));
  };

  const saveTicker = async () => {
    setSaving(true);
    const ok = await updateSiteSettings({ ticker_items: tickerItems as any });
    if (ok) { flashMsg('TICKER SAVED'); onSettingsChanged(); }
    else flashMsg('SAVE FAILED');
    setSaving(false);
  };

  // ---------- SOCIAL ----------
  const updateSocialItem = (index: number, field: keyof SocialLink, value: string) => {
    const updated = [...socialLinks];
    updated[index] = { ...updated[index], [field]: value };
    setSocialLinks(updated);
  };

  const addSocialItem = () => {
    setSocialLinks([...socialLinks, { category: 'Music & Streams', label: 'NEW LINK', url: 'https://' }]);
  };

  const removeSocialItem = (index: number) => {
    setSocialLinks(socialLinks.filter((_, i) => i !== index));
  };

  const saveSocial = async () => {
    setSaving(true);
    const ok = await updateSiteSettings({ social_links: socialLinks as any });
    if (ok) { flashMsg('SOCIAL LINKS SAVED'); onSettingsChanged(); }
    else flashMsg('SAVE FAILED');
    setSaving(false);
  };

  // ---------- SITE ----------
  const saveSite = async () => {
    setSaving(true);
    const ok = await updateSiteSettings({
      site_name: siteName,
      vip_formspree_endpoint: vipEndpoint,
      logo_url: logoUrl,
    });
    if (ok) { flashMsg('SITE SETTINGS SAVED'); onSettingsChanged(); }
    else flashMsg('SAVE FAILED');
    setSaving(false);
  };

  const updateHeaderButton = (index: number, field: keyof HeaderButton, value: string | boolean) => {
    const updated = [...headerButtons];
    updated[index] = { ...updated[index], [field]: value } as HeaderButton;
    setHeaderButtons(updated);
  };

  const addHeaderButton = () => {
    setHeaderButtons([...headerButtons, { label: 'NEW', url: 'https://', visible: true }]);
  };

  const removeHeaderButton = (index: number) => {
    setHeaderButtons(headerButtons.filter((_, i) => i !== index));
  };

  const saveHeaderButtons = async () => {
    setSaving(true);
    const ok = await updateSiteSettings({ header_buttons: headerButtons as any });
    if (ok) { flashMsg('HEADER BUTTONS SAVED'); onSettingsChanged(); }
    else flashMsg('SAVE FAILED');
    setSaving(false);
  };

  if (!open) return null;

  return (
    <div className="admin-overlay" onClick={onClose}>
      <div className="admin-panel" onClick={(e) => e.stopPropagation()}>
        <div className="admin-header">
          <span className="admin-title">ADMIN CONTROL // 77373</span>
          <button className="admin-close" onClick={onClose}>&#215;</button>
        </div>

        <div className="admin-tabs">
          <button className={`admin-tab ${tab === 'tracks' ? 'active' : ''}`} onClick={() => setTab('tracks')}>TRACKS</button>
          <button className={`admin-tab ${tab === 'ticker' ? 'active' : ''}`} onClick={() => setTab('ticker')}>TICKER</button>
          <button className={`admin-tab ${tab === 'social' ? 'active' : ''}`} onClick={() => setTab('social')}>SOCIAL</button>
          <button className={`admin-tab ${tab === 'site' ? 'active' : ''}`} onClick={() => setTab('site')}>SITE</button>
        </div>

        {adminMsg && <div className="admin-msg">{adminMsg}</div>}

        <div className="admin-body">
          {/* TRACKS TAB */}
          {tab === 'tracks' && (
            <>
              <button className="admin-add-btn" onClick={startAddNew} disabled={saving}>+ ADD NEW TRACK</button>
              {editingTrack && (
                <div className="admin-edit-form">
                  <h4>{isAddingNew ? 'NEW TRACK' : 'EDIT TRACK'}</h4>
                  <div className="admin-form-grid">
                    <label>ID</label>
                    <input value={editingTrack.id} onChange={(e) => updateField('id', e.target.value)} disabled={!isAddingNew} />
                    <label>Title</label>
                    <input value={editingTrack.title} onChange={(e) => updateField('title', e.target.value)} />
                    <label>Artist</label>
                    <input value={editingTrack.artist || ''} onChange={(e) => updateField('artist', e.target.value)} />
                    <label>Type</label>
                    <select value={editingTrack.type} onChange={(e) => updateField('type', e.target.value)}>
                      <option value="audio">audio</option>
                      <option value="video">video</option>
                    </select>
                    <label>Meta</label>
                    <input value={editingTrack.meta} onChange={(e) => updateField('meta', e.target.value)} />
                    <label>Source URL</label>
                    <input value={editingTrack.src} onChange={(e) => updateField('src', e.target.value)} />
                    <label>Tags</label>
                    <input value={editingTrack.tags} onChange={(e) => updateField('tags', e.target.value)} />
                    <label>Album Art URL</label>
                    <input value={editingTrack.album_art || ''} onChange={(e) => updateField('album_art', e.target.value)} placeholder="https://..." />
                    <label>Video URL (optional)</label>
                    <input value={editingTrack.video_url || ''} onChange={(e) => updateField('video_url', e.target.value)} placeholder="https://..." />
                    <label>VIP</label>
                    <select value={String(editingTrack.vip)} onChange={(e) => updateField('vip', e.target.value === 'true')}>
                      <option value="false">false</option>
                      <option value="true">true</option>
                    </select>
                  </div>
                  <div className="admin-form-actions">
                    <button className="admin-save-btn" onClick={saveTrack} disabled={saving}>{saving ? 'SAVING...' : 'SAVE'}</button>
                    <button className="admin-cancel-btn" onClick={() => { setEditingTrack(null); setIsAddingNew(false); }}>CANCEL</button>
                  </div>
                </div>
              )}
              <div className="admin-track-list">
                {tracks.map((track) => (
                  <div key={track.id} className="admin-track-row">
                    <div className="admin-track-info">
                      <span className="admin-track-type" style={{ color: track.type === 'video' ? 'var(--hot-pink)' : 'var(--neon-green)' }}>
                        {track.type === 'video' ? 'VID' : 'AUD'}
                      </span>
                      <span className="admin-track-title">{track.title}</span>
                      {track.vip && <span className="admin-vip-badge">VIP</span>}
                    </div>
                    <div className="admin-track-actions">
                      <button className="admin-edit-btn" onClick={() => startEdit(track)}>EDIT</button>
                      <button className="admin-del-btn" onClick={() => deleteTrack(track.id)} disabled={saving}>DEL</button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* TICKER TAB */}
          {tab === 'ticker' && (
            <>
              <p className="admin-desc">Edit the scrolling news ticker messages at the top of the site.</p>
              {tickerItems.map((item, i) => (
                <div key={i} className="admin-ticker-row">
                  <input
                    value={item.text}
                    onChange={(e) => updateTickerItem(i, 'text', e.target.value)}
                    className="admin-ticker-input"
                  />
                  <select value={item.color} onChange={(e) => updateTickerItem(i, 'color', e.target.value)}>
                    <option value="green">GREEN</option>
                    <option value="pink">PINK</option>
                    <option value="cyan">CYAN</option>
                  </select>
                  <button className="admin-del-btn" onClick={() => removeTickerItem(i)}>DEL</button>
                </div>
              ))}
              <div className="admin-form-actions">
                <button className="admin-add-btn" onClick={addTickerItem}>+ ADD</button>
                <button className="admin-save-btn" onClick={saveTicker} disabled={saving}>{saving ? 'SAVING...' : 'SAVE TICKER'}</button>
              </div>
            </>
          )}

          {/* SOCIAL TAB */}
          {tab === 'social' && (
            <>
              <p className="admin-desc">Edit the links in the slide-out social tray.</p>
              {socialLinks.map((link, i) => (
                <div key={i} className="admin-social-row">
                  <input value={link.category} onChange={(e) => updateSocialItem(i, 'category', e.target.value)} placeholder="Category" />
                  <input value={link.label} onChange={(e) => updateSocialItem(i, 'label', e.target.value)} placeholder="Label" />
                  <input value={link.url} onChange={(e) => updateSocialItem(i, 'url', e.target.value)} placeholder="URL" />
                  <button className="admin-del-btn" onClick={() => removeSocialItem(i)}>DEL</button>
                </div>
              ))}
              <div className="admin-form-actions">
                <button className="admin-add-btn" onClick={addSocialItem}>+ ADD</button>
                <button className="admin-save-btn" onClick={saveSocial} disabled={saving}>{saving ? 'SAVING...' : 'SAVE SOCIAL'}</button>
              </div>
            </>
          )}

          {/* SITE TAB */}
          {tab === 'site' && (
            <>
              <p className="admin-desc">Global site configuration.</p>
              <div className="admin-form-grid">
                <label>Site Name</label>
                <input value={siteName} onChange={(e) => setSiteName(e.target.value)} />
                <label>Logo URL</label>
                <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://... (leave blank for text logo)" />
                <label>VIP Formspree Endpoint</label>
                <input value={vipEndpoint} onChange={(e) => setVipEndpoint(e.target.value)} placeholder="https://formspree.io/f/XXXX" />
              </div>
              <div className="admin-form-actions">
                <button className="admin-save-btn" onClick={saveSite} disabled={saving}>{saving ? 'SAVING...' : 'SAVE SITE SETTINGS'}</button>
              </div>

              <hr className="admin-divider" />

              <p className="admin-desc">Header buttons — toggle visibility and edit URLs anytime.</p>
              {headerButtons.map((btn, i) => (
                <div key={i} className="admin-header-btn-row">
                  <input value={btn.label} onChange={(e) => updateHeaderButton(i, 'label', e.target.value)} placeholder="Label" />
                  <input value={btn.url} onChange={(e) => updateHeaderButton(i, 'url', e.target.value)} placeholder="URL" />
                  <select value={String(btn.visible)} onChange={(e) => updateHeaderButton(i, 'visible', e.target.value === 'true')}>
                    <option value="true">VISIBLE</option>
                    <option value="false">HIDDEN</option>
                  </select>
                  <button className="admin-del-btn" onClick={() => removeHeaderButton(i)}>DEL</button>
                </div>
              ))}
              <div className="admin-form-actions">
                <button className="admin-add-btn" onClick={addHeaderButton}>+ ADD</button>
                <button className="admin-save-btn" onClick={saveHeaderButtons} disabled={saving}>{saving ? 'SAVING...' : 'SAVE HEADER BUTTONS'}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
