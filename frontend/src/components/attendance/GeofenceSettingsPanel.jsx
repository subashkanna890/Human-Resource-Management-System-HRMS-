import React, { useEffect, useState } from 'react';
import { MapPin, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../../api';

export default function GeofenceSettingsPanel({ data, refresh, notify }) {
  const initial = data?.geofence_settings || {};
  const [cfg, setCfg] = useState({
    enable_location_attendance: initial.enable_location_attendance !== false,
    require_gps: Boolean(initial.require_gps),
    enable_geofencing: Boolean(initial.enable_geofencing),
    max_accuracy_meters: Number(initial.max_accuracy_meters || 150),
    allow_remote: initial.allow_remote !== false,
    allow_field: initial.allow_field !== false,
    allow_outside_exception: initial.allow_outside_exception !== false,
    allow_multiple_sessions: initial.allow_multiple_sessions !== false,
    offices: Array.isArray(initial.offices) ? initial.offices : [],
  });
  const [newOffice, setNewOffice] = useState({ name: '', lat: '', lon: '', radius_meters: 200 });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data?.geofence_settings) {
      setCfg((prev) => ({ ...prev, ...data.geofence_settings, offices: data.geofence_settings.offices || [] }));
    }
  }, [data?.geofence_settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateGeofenceSettings(cfg);
      notify('Geofence & location settings saved');
      refresh();
    } catch (err) {
      notify(err.message || 'Unable to save settings');
    } finally {
      setSaving(false);
    }
  };

  const addOffice = () => {
    const lat = Number(newOffice.lat);
    const lon = Number(newOffice.lon);
    if (!newOffice.name.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      notify('Enter a valid office name, latitude, and longitude');
      return;
    }
    const nextOffices = [
      ...cfg.offices,
      {
        id: Date.now(),
        name: newOffice.name.trim(),
        lat,
        lon,
        radius_meters: Math.max(25, Number(newOffice.radius_meters || 200)),
      },
    ];
    setCfg({ ...cfg, offices: nextOffices });
    setNewOffice({ name: '', lat: '', lon: '', radius_meters: 200 });
  };

  const removeOffice = (idx) => {
    setCfg({ ...cfg, offices: cfg.offices.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-5">
      <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[var(--text-primary)] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#DB1577]" /> Location &amp; Geofencing Policy
            </h3>
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              Configure GPS verification, approved office boundaries, and exception rules.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-[13px] font-bold text-white bg-[#DB1577] hover:bg-[#BE1266] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-[13px]">
          {[
            ['enable_location_attendance', 'Enable location-based attendance'],
            ['require_gps', 'Require GPS on check-in'],
            ['enable_geofencing', 'Enable office geofencing'],
            ['allow_remote', 'Allow remote work check-in'],
            ['allow_field', 'Allow field employee check-in'],
            ['allow_outside_exception', 'Allow outside-zone exception requests'],
            ['allow_multiple_sessions', 'Allow multiple sessions per day'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 p-3 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]/50 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg[key])}
                onChange={(e) => setCfg({ ...cfg, [key]: e.target.checked })}
                className="w-4 h-4 accent-[#DB1577]"
              />
              <span className="font-semibold text-[var(--text-primary)]">{label}</span>
            </label>
          ))}
        </div>

        <div className="max-w-xs">
          <label className="block text-[12px] font-semibold text-[var(--text-secondary)] mb-1">
            Maximum acceptable GPS uncertainty (meters)
          </label>
          <input
            type="number"
            min="10"
            max="5000"
            value={cfg.max_accuracy_meters}
            onChange={(e) => setCfg({ ...cfg, max_accuracy_meters: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] text-[13px]"
          />
        </div>
      </div>

      <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-4">
        <h4 className="text-[15px] font-bold text-[var(--text-primary)]">Approved Office Locations</h4>
        <div className="grid sm:grid-cols-5 gap-3 items-end text-[13px]">
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold text-[var(--text-secondary)] mb-1">Office Name</label>
            <input
              value={newOffice.name}
              onChange={(e) => setNewOffice({ ...newOffice, name: e.target.value })}
              placeholder="e.g. Head Office"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[var(--text-secondary)] mb-1">Latitude</label>
            <input
              value={newOffice.lat}
              onChange={(e) => setNewOffice({ ...newOffice, lat: e.target.value })}
              placeholder="9.9312"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] font-mono"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[var(--text-secondary)] mb-1">Longitude</label>
            <input
              value={newOffice.lon}
              onChange={(e) => setNewOffice({ ...newOffice, lon: e.target.value })}
              placeholder="76.2673"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] font-mono"
            />
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)] mb-1">Radius (m)</label>
              <input
                type="number"
                min="25"
                value={newOffice.radius_meters}
                onChange={(e) => setNewOffice({ ...newOffice, radius_meters: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)] font-mono"
              />
            </div>
            <button
              type="button"
              onClick={addOffice}
              className="h-[38px] px-3 rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-primary)] text-[var(--text-primary)] hover:border-[#DB1577] cursor-pointer flex items-center"
              title="Add office"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {cfg.offices.length === 0 ? (
          <div className="text-[13px] text-[var(--text-secondary)] py-3">
            No geofenced office locations configured yet. Add an office above and click Save Settings.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-primary)] border border-[var(--border-primary)] rounded-[12px] overflow-hidden">
            {cfg.offices.map((off, idx) => (
              <div key={off.id || idx} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px] bg-[var(--bg-card)]">
                <div>
                  <div className="font-bold text-[var(--text-primary)]">{off.name}</div>
                  <div className="text-[12px] font-mono text-[var(--text-secondary)]">
                    {off.lat}, {off.lon} · Radius {off.radius_meters} m
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeOffice(idx)}
                  className="p-2 rounded-[8px] text-[var(--text-secondary)] hover:text-[#DC2626] hover:bg-[var(--danger-soft)] cursor-pointer"
                  aria-label={`Remove ${off.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
