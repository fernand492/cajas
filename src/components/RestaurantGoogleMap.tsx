/// <reference types="google.maps" />
import React, { useState, useEffect } from 'react';
import { Map, AdvancedMarker, Pin, InfoWindow, useMap } from '@vis.gl/react-google-maps';
import { MapPin, Navigation, ExternalLink, Sparkles, Utensils } from 'lucide-react';
import { FoodChoice } from '../types';
import { getRestaurantCoordinates, CADIZ_DEFAULT_CENTER } from '../utils/geoCoordinates';

export interface MapMarkerItem {
  restaurant: FoodChoice;
  badgeLabel?: string;
  badgeColor?: 'winner' | 'optionA' | 'optionB' | 'default';
}

interface RestaurantGoogleMapProps {
  markers: MapMarkerItem[];
  selectedId?: string;
  onSelectRestaurant?: (restaurant: FoodChoice) => void;
  height?: string;
  zoom?: number;
  interactive?: boolean;
}

// Controller component to smoothly center/fit bounds when markers change
function MapController({ markers, selectedId }: { markers: MapMarkerItem[]; selectedId?: string }) {
  const map = useMap();

  useEffect(() => {
    if (!map || markers.length === 0) return;

    if (selectedId) {
      const target = markers.find((m) => m.restaurant.id === selectedId);
      if (target) {
        const coords = getRestaurantCoordinates(target.restaurant);
        map.panTo(coords);
        map.setZoom(14);
        return;
      }
    }

    if (markers.length === 1) {
      const coords = getRestaurantCoordinates(markers[0].restaurant);
      map.panTo(coords);
      map.setZoom(14);
    } else if (markers.length > 1) {
      try {
        if (typeof google !== 'undefined' && google.maps && google.maps.LatLngBounds) {
          const bounds = new google.maps.LatLngBounds();
          markers.forEach((m) => {
            const c = getRestaurantCoordinates(m.restaurant);
            bounds.extend(c);
          });
          map.fitBounds(bounds, { top: 50, right: 50, bottom: 50, left: 50 });
        }
      } catch {
        // Graceful fallback if maps library not yet loaded
      }
    }
  }, [map, markers, selectedId]);

  return null;
}

export const RestaurantGoogleMap: React.FC<RestaurantGoogleMapProps> = ({
  markers,
  selectedId,
  onSelectRestaurant,
  height = '360px',
  zoom = 12,
  interactive = true,
}) => {
  const [activeMarker, setActiveMarker] = useState<MapMarkerItem | null>(null);

  useEffect(() => {
    if (markers.length === 1) {
      setActiveMarker(markers[0]);
    } else if (selectedId) {
      const matched = markers.find((m) => m.restaurant.id === selectedId);
      if (matched) setActiveMarker(matched);
    }
  }, [markers, selectedId]);

  const defaultCenter =
    markers.length > 0 ? getRestaurantCoordinates(markers[0].restaurant) : CADIZ_DEFAULT_CENTER;

  const getPinColors = (type?: string) => {
    switch (type) {
      case 'winner':
        return {
          background: '#f59e0b',
          borderColor: '#b45309',
          glyphColor: '#78350f',
          scale: 1.3,
        };
      case 'optionA':
        return {
          background: '#f43f5e',
          borderColor: '#be123c',
          glyphColor: '#881337',
          scale: 1.25,
        };
      case 'optionB':
        return {
          background: '#0ea5e9',
          borderColor: '#0369a1',
          glyphColor: '#082f49',
          scale: 1.25,
        };
      default:
        return {
          background: '#10b981',
          borderColor: '#047857',
          glyphColor: '#064e3b',
          scale: 1.1,
        };
    }
  };

  return (
    <div
      className="relative w-full rounded-2xl overflow-hidden border border-slate-700/60 shadow-xl bg-slate-950"
      style={{ height }}
    >
      <Map
        mapId="DEMO_MAP_ID"
        defaultCenter={defaultCenter}
        defaultZoom={zoom}
        gestureHandling={interactive ? 'greedy' : 'none'}
        disableDefaultUI={!interactive}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full"
      >
        <MapController markers={markers} selectedId={selectedId} />

        {markers.map((item) => {
          const coords = getRestaurantCoordinates(item.restaurant);
          const pin = getPinColors(item.badgeColor);

          return (
            <AdvancedMarker
              key={item.restaurant.id}
              position={coords}
              title={item.restaurant.name}
              onClick={() => {
                setActiveMarker(item);
                if (onSelectRestaurant) {
                  onSelectRestaurant(item.restaurant);
                }
              }}
            >
              <Pin
                background={pin.background}
                borderColor={pin.borderColor}
                glyphColor={pin.glyphColor}
                scale={pin.scale}
              >
                <span className="text-white text-xs font-bold">🍴</span>
              </Pin>
            </AdvancedMarker>
          );
        })}

        {activeMarker && (
          <InfoWindow
            position={getRestaurantCoordinates(activeMarker.restaurant)}
            onCloseClick={() => setActiveMarker(null)}
            maxWidth={280}
            headerContent={
              <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5 pr-2">
                <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">{activeMarker.restaurant.name}</span>
              </div>
            }
          >
            <div className="text-xs text-slate-700 py-1 space-y-2">
              {activeMarker.badgeLabel && (
                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                  {activeMarker.badgeLabel}
                </span>
              )}

              {activeMarker.restaurant.address && (
                <p className="flex items-start gap-1 text-slate-600">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  <span>{activeMarker.restaurant.address}</span>
                </p>
              )}

              {activeMarker.restaurant.cuisine && (
                <p className="text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  {activeMarker.restaurant.cuisine}
                </p>
              )}

              <div className="pt-1 flex items-center gap-2">
                <a
                  href={
                    activeMarker.restaurant.mapsUrl ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${activeMarker.restaurant.name} ${activeMarker.restaurant.address || ''}`
                    )}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] shadow-sm transition-colors"
                >
                  <Navigation className="w-3 h-3" />
                  <span>Cómo llegar</span>
                </a>
              </div>
            </div>
          </InfoWindow>
        )}
      </Map>

      {/* Top attribution badge */}
      <div className="absolute top-2 left-2 z-10 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/85 backdrop-blur-md text-[11px] font-semibold text-slate-200 border border-slate-700/60 shadow">
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Google Maps Interactivo</span>
        </span>
      </div>
    </div>
  );
};
