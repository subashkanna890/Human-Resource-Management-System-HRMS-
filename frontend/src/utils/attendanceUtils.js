/**
 * Shared attendance, geolocation, geofence, and duration utilities.
 * Uses real browser coordinates only — never hardcodes any office or city.
 */

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function evaluateClientGeofence(coords, accuracy, geofenceSettings) {
  if (!geofenceSettings || geofenceSettings.enable_location_attendance === false) {
    return { status: 'disabled', label: 'Location tracking disabled', office: '', distance: null, radius: null };
  }
  if (!coords) {
    return { status: 'unavailable', label: 'Location unavailable', office: '', distance: null, radius: null };
  }
  const maxAcc = Number(geofenceSettings.max_accuracy_meters || 150);
  if (Number.isFinite(accuracy) && accuracy > maxAcc) {
    return {
      status: 'low_accuracy',
      label: `Location accuracy too low (±${Math.round(accuracy)} m)`,
      office: '',
      distance: null,
      radius: null,
    };
  }
  const offices = (geofenceSettings.offices || []).filter((o) => o.lat != null && o.lon != null && o.lat !== '' && o.lon !== '');
  if (!geofenceSettings.enable_geofencing || offices.length === 0) {
    return {
      status: 'detected',
      label: 'Location detected',
      office: '',
      distance: null,
      radius: null,
    };
  }
  let best = null;
  for (const off of offices) {
    const olat = Number(off.lat);
    const olon = Number(off.lon);
    const radius = Number(off.radius_meters || 200);
    if (!Number.isFinite(olat) || !Number.isFinite(olon)) continue;
    const distance = haversineMeters(coords.lat, coords.lon, olat, olon);
    if (!best || distance < best.distance) {
      best = {
        office: off.name || 'Office',
        lat: olat,
        lon: olon,
        distance: Math.round(distance),
        radius,
        status: distance <= radius ? 'within_zone' : 'outside_zone',
      };
    }
  }
  if (!best) {
    return { status: 'detected', label: 'Location detected', office: '', distance: null, radius: null };
  }
  return {
    ...best,
    label: best.status === 'within_zone'
      ? `Within approved work zone (${best.office})`
      : `Outside approved work zone (${best.distance} m from ${best.office})`,
  };
}

export async function detectDeviceLocation() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw Object.assign(new Error('Location services are not supported by this browser.'), { code: 'UNAVAILABLE' });
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        const accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;
        let address = '';
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lon}&zoom=17`,
            { headers: { Accept: 'application/json' } },
          );
          if (resp.ok) {
            const j = await resp.json();
            const parts = [
              j?.address?.suburb || j?.address?.neighbourhood || j?.address?.road,
              j?.address?.city || j?.address?.town || j?.address?.county || j?.address?.state_district,
            ].filter(Boolean);
            address = parts.join(', ') || (j?.display_name ? j.display_name.split(',').slice(0, 3).join(', ') : '');
          }
        } catch {
          // Graceful fallback to coordinates when offline or rate-limited
        }
        resolve({
          coords,
          coordsString: `${coords.lat.toFixed(6)}, ${coords.lon.toFixed(6)}`,
          accuracy,
          address: address || `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`,
          updatedAt: new Date(),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(Object.assign(new Error('Location permission denied. Allow location access in browser settings.'), { code: 'DENIED' }));
        } else if (err.code === 3) {
          reject(Object.assign(new Error('Location request timed out. Please retry.'), { code: 'TIMEOUT' }));
        } else {
          reject(Object.assign(new Error('Location unavailable. Check GPS or network connection.'), { code: 'UNAVAILABLE' }));
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

export function getTimezoneShort(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || '';
  } catch {
    return '';
  }
}

export function formatClock12(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatFullDate(date) {
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDurationHMS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatTimeShort(ts) {
  if (!ts) return '—';
  const normalized = String(ts).replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) {
    const m = String(ts).match(/(\d{2}:\d{2})/);
    return m ? m[1] : String(ts);
  }
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDateRow(ts) {
  if (!ts) return '—';
  const d = new Date(String(ts).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(ts).slice(0, 10);
  const datePart = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const dayPart = d.toLocaleDateString('en-GB', { weekday: 'short' });
  return `${datePart} (${dayPart})`;
}

export function getSessionDateKey(ts) {
  return String(ts || '').slice(0, 10);
}

export function computeTodaySummary(sessions = [], nowMs = Date.now()) {
  const todayKey = new Date(nowMs).toISOString().slice(0, 10);
  const todaySessions = sessions.filter((s) => getSessionDateKey(s.check_in) === todayKey);

  let completedHours = 0;
  let totalBreakMinutes = 0;
  let openSession = null;
  let latestCompleted = null;

  for (const s of todaySessions) {
    totalBreakMinutes += Number(s.break_minutes || 0);
    if (!s.check_out) {
      if (!openSession) openSession = s;
    } else {
      const h = Number(s.worked_hours || 0);
      if (h > 0 && h <= 24) completedHours += h;
      if (!latestCompleted) latestCompleted = s;
    }
  }

  let openSeconds = 0;
  if (openSession?.check_in) {
    const startMs = new Date(String(openSession.check_in).replace(' ', 'T')).getTime();
    if (!Number.isNaN(startMs)) {
      openSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    }
  }

  const completedSeconds = Math.round(completedHours * 3600);
  return {
    todayKey,
    todaySessions,
    openSession,
    latestCompleted,
    completedSeconds,
    openSeconds,
    totalSecondsToday: completedSeconds + openSeconds,
    totalBreakMinutes,
    hasStaleOpen: openSeconds > 16 * 3600,
  };
}
