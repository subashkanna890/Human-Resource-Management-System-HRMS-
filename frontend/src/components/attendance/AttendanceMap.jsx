import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPinOff, Navigation } from 'lucide-react';

/**
 * Interactive Leaflet GPS map for AixoHR Attendance.
 * Displays real device coordinates, GPS accuracy circle, and office geofence boundary.
 * Never hardcodes any city or fallback coordinate.
 */
export default function AttendanceMap({
  location,
  geofence,
  status, // idle | loading | ready | denied | timeout | unavailable
  errorMessage,
  onRetry,
  className = '',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const lat = location?.coords?.lat;
  const lon = location?.coords?.lon;
  const accuracy = location?.accuracy;

  useEffect(() => {
    if (!containerRef.current || lat == null || lon == null) return undefined;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
      }).setView([lat, lon], 16);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(mapRef.current);

      layerGroupRef.current = L.layerGroup().addTo(mapRef.current);
    }

    const group = layerGroupRef.current;
    group.clearLayers();

    // Office geofence circle when configured
    if (geofence?.lat != null && geofence?.lon != null && geofence?.radius) {
      L.circle([geofence.lat, geofence.lon], {
        radius: Number(geofence.radius),
        color: geofence.status === 'within_zone' ? '#16A34A' : '#FF601B',
        fillColor: geofence.status === 'within_zone' ? '#16A34A' : '#FF601B',
        fillOpacity: 0.1,
        weight: 1.5,
        dashArray: '5 5',
      }).addTo(group);
    }

    // GPS accuracy circle
    if (Number.isFinite(accuracy) && accuracy > 0) {
      L.circle([lat, lon], {
        radius: Math.min(accuracy, 1500),
        color: '#DB1577',
        fillColor: '#DB1577',
        fillOpacity: 0.16,
        weight: 1.2,
      }).addTo(group);
    }

    // Current employee position pin
    const markerIcon = L.divIcon({
      className: 'ax-gps-pin',
      html: `<div style="width:28px;height:28px;border-radius:9999px;background:linear-gradient(135deg,#DB1577,#FF601B);border:3px solid #fff;box-shadow:0 6px 16px rgba(219,21,119,0.45);display:flex;align-items:center;justify-content:center;">
        <div style="width:8px;height:8px;border-radius:9999px;background:#fff;"></div>
      </div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    L.marker([lat, lon], { icon: markerIcon }).addTo(group);

    mapRef.current.setView([lat, lon], accuracy && accuracy > 300 ? 14 : 16, { animate: true });
    setTimeout(() => mapRef.current?.invalidateSize(), 120);
  }, [lat, lon, accuracy, geofence?.lat, geofence?.lon, geofence?.radius, geofence?.status]);

  useEffect(() => () => {
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    }
  }, []);

  const hasCoords = lat != null && lon != null;

  return (
    <div
      className={`relative w-full h-[160px] sm:h-[210px] rounded-[14px] overflow-hidden border border-[var(--border-primary)] bg-[var(--bg-secondary)] ${className}`}
    >
      {hasCoords && (
        <div
          ref={containerRef}
          className="w-full h-full z-0 ax-leaflet-map"
          aria-label="Current attendance location map"
        />
      )}

      {!hasCoords && status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-4">
          <Loader2 className="w-6 h-6 animate-spin text-[#DB1577]" />
          <div className="text-[13px] font-semibold text-[var(--text-primary)]">Getting your location…</div>
          <div className="text-[11px] text-[var(--text-secondary)]">Waiting for GPS signal from your device</div>
        </div>
      )}

      {!hasCoords && status !== 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-4">
          {status === 'denied' || status === 'unavailable' || status === 'timeout' ? (
            <MapPinOff className="w-6 h-6 text-[#FF601B]" />
          ) : (
            <Navigation className="w-6 h-6 text-[var(--text-secondary)]" />
          )}
          <div className="text-[13px] font-semibold text-[var(--text-primary)]">
            {status === 'denied'
              ? 'Location permission denied'
              : status === 'timeout'
                ? 'Location request timed out'
                : status === 'unavailable'
                  ? 'Location unavailable'
                  : 'Enable GPS to view your location'}
          </div>
          {errorMessage && (
            <div className="text-[11px] text-[var(--text-secondary)] max-w-xs">{errorMessage}</div>
          )}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-1 px-3.5 py-1.5 rounded-[10px] text-[12px] font-bold bg-[#DB1577] text-white hover:bg-[#BE1266] transition-colors cursor-pointer"
            >
              {status === 'idle' ? 'Detect Location' : 'Retry Location'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
