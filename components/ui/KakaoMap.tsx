"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Lock, Move } from "lucide-react";
import { CLINIC, MAP } from "@/lib/constants";

interface MapPoint {
  x: number;
  y: number;
}

declare global {
  interface Window {
    kakao: {
      maps: {
        load: (callback: () => void) => void;
        Map: new (
          container: HTMLElement,
          options: {
            center: unknown;
            level: number;
            draggable?: boolean;
            scrollwheel?: boolean;
          }
        ) => {
          setCenter: (latlng: unknown) => void;
          setDraggable: (draggable: boolean) => void;
          setZoomable: (zoomable: boolean) => void;
          getProjection: () => {
            containerPointFromCoords: (latlng: unknown) => MapPoint;
            coordsFromContainerPoint: (point: MapPoint) => unknown;
          };
          getLevel: () => number;
          setLevel: (level: number, options: { anchor: unknown }) => void;
        };
        LatLng: new (lat: number, lng: number) => unknown;
        Point: new (x: number, y: number) => MapPoint;
        Marker: new (options: { map: unknown; position: unknown }) => unknown;
        InfoWindow: new (options: {
          content: string;
          removable?: boolean;
          disableAutoPan?: boolean;
        }) => { open: (map: unknown, marker: unknown) => void };
        CustomOverlay: new (options: {
          map: unknown;
          position: unknown;
          content: HTMLElement;
          xAnchor: number;
          yAnchor: number;
        }) => unknown;
        services: {
          Geocoder: new () => {
            addressSearch: (
              address: string,
              callback: (
                result: { x: string; y: string }[],
                status: string
              ) => void
            ) => void;
          };
          Status: { OK: string };
        };
      };
    };
  }
}

interface KakaoMapProps {
  className?: string;
  zoomLevel?: number;
  markerOffsetX?: number;
  mobileMarkerOffsetX?: number;
  markerOffsetY?: number;
  mobileMarkerOffsetY?: number;
  showZoomControl?: boolean;
  labelPlacement?: "above" | "right";
  clinicName?: string;
  clinicAddress?: string;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Cloud Secret Manager에서 주입된 값에 공백/줄바꿈이 포함될 수 있으므로 trim 처리
const KAKAO_APP_KEY = (
  process.env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY ?? ""
).trim();
const hasKey = !!KAKAO_APP_KEY;

const TOUCH_OR_NARROW_QUERY = "(pointer: coarse), (max-width: 767px)";

function subscribeTouchOrNarrow(callback: () => void) {
  const mq = window.matchMedia(TOUCH_OR_NARROW_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getTouchOrNarrowSnapshot() {
  return window.matchMedia(TOUCH_OR_NARROW_QUERY).matches;
}

function getTouchOrNarrowServerSnapshot() {
  return false;
}

export function KakaoMap({
  className = "",
  zoomLevel = MAP.zoomLevel,
  markerOffsetX = 0,
  mobileMarkerOffsetX = 0,
  markerOffsetY = 0,
  mobileMarkerOffsetY = markerOffsetY,
  showZoomControl = false,
  labelPlacement = "above",
  clinicName = CLINIC.name,
  clinicAddress = CLINIC.address,
}: KakaoMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<InstanceType<Window["kakao"]["maps"]["Map"]> | null>(null);
  const zoomBy = useRef<((step: number) => void) | null>(null);
  const [error, setError] = useState(!hasKey);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasMarker, setHasMarker] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const isTouchOrNarrow = useSyncExternalStore(
    subscribeTouchOrNarrow,
    getTouchOrNarrowSnapshot,
    getTouchOrNarrowServerSnapshot,
  );
  const isLocked = isTouchOrNarrow && !isUnlocked;

  useEffect(() => {
    if (!KAKAO_APP_KEY || error || !mapRef.current) return;

    // 이미 SDK가 로드되어 있으면 바로 초기화
    if (window.kakao?.maps) {
      window.kakao.maps.load(() => initMap());
      return;
    }

    const script = document.createElement("script");
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_APP_KEY}&libraries=services&autoload=false`;
    script.async = true;
    script.onload = () => {
      window.kakao.maps.load(() => initMap());
    };
    script.onerror = () => setError(true);
    document.head.appendChild(script);

    function initMap() {
      try {
        const container = mapRef.current;
        if (!container) return;

        const { kakao } = window;
        const fallbackCoords = new kakao.maps.LatLng(MAP.lat, MAP.lng);

        const initialTouchOrNarrow = window.matchMedia(TOUCH_OR_NARROW_QUERY).matches;
        const map = new kakao.maps.Map(container, {
          center: fallbackCoords,
          level: zoomLevel,
          draggable: !initialTouchOrNarrow,
          scrollwheel: false,
        });
        mapInstanceRef.current = map;

        const infoContent = `<div style="padding:5px 10px;font-size:15px;font-weight:600;white-space:nowrap;">${escapeHtml(clinicName)}</div>`;

        const createMarker = (position: unknown) => {
          map.setCenter(position);
          const effectiveMarkerOffsetX = initialTouchOrNarrow
            ? mobileMarkerOffsetX
            : markerOffsetX;
          const effectiveMarkerOffsetY = initialTouchOrNarrow
            ? mobileMarkerOffsetY
            : markerOffsetY;
          if (effectiveMarkerOffsetX || effectiveMarkerOffsetY) {
            const projection = map.getProjection();
            const point = projection.containerPointFromCoords(position);
            const center = new kakao.maps.Point(
              point.x - container.clientWidth * effectiveMarkerOffsetX,
              point.y - container.clientHeight * effectiveMarkerOffsetY,
            );
            map.setCenter(projection.coordsFromContainerPoint(center));
          }

          const marker = new kakao.maps.Marker({ map, position });
          if (showZoomControl) {
            zoomBy.current = (step) => {
              map.setLevel(map.getLevel() + step, { anchor: position });
            };
            setHasMarker(true);
          }

          if (labelPlacement === "right") {
            const label = document.createElement("div");
            label.className =
              "ml-4 -translate-y-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-sm font-semibold whitespace-nowrap text-gray-900 shadow-sm";
            label.textContent = clinicName;

            new kakao.maps.CustomOverlay({
              map,
              position,
              content: label,
              xAnchor: 0,
              yAnchor: 0.5,
            });
            return;
          }

          const infoWindow = new kakao.maps.InfoWindow({
            content: infoContent,
            disableAutoPan: effectiveMarkerOffsetX !== 0 || effectiveMarkerOffsetY !== 0,
          });
          infoWindow.open(map, marker);
        };

        // 주소로 좌표 검색
        const geocoder = new kakao.maps.services.Geocoder();
        geocoder.addressSearch(clinicAddress, (result, status) => {
          if (
            status === kakao.maps.services.Status.OK &&
            result.length > 0
          ) {
            const position = new kakao.maps.LatLng(
              parseFloat(result[0].y),
              parseFloat(result[0].x)
            );
            createMarker(position);
          } else {
            createMarker(fallbackCoords);
          }
        });
        setIsLoaded(true);
      } catch {
        queueMicrotask(() => setError(true));
      }
    }
  }, [
    clinicAddress,
    clinicName,
    error,
    labelPlacement,
    markerOffsetX,
    mobileMarkerOffsetX,
    markerOffsetY,
    mobileMarkerOffsetY,
    showZoomControl,
    zoomLevel,
  ]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.setDraggable(!isLocked);
    // 데스크톱에서는 마우스 휠 스크롤 트랩을 막고, 모바일은 잠금 해제 시 핀치 줌 허용
    map.setZoomable(isTouchOrNarrow ? !isLocked : false);
  }, [isLoaded, isLocked, isTouchOrNarrow]);

  if (error) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border border-gray-200 bg-gray-100 ${className}`}
      >
        <div className="text-center">
          <p className="text-sm text-gray-500">지도를 불러올 수 없습니다</p>
          <a
            href={`https://map.kakao.com/link/search/${encodeURIComponent(clinicAddress)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-primary)] underline"
          >
            카카오맵에서 보기 <span className="sr-only">(새 창)</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      role={showZoomControl || isTouchOrNarrow ? "group" : "img"}
      aria-label={`${clinicName} 위치 지도 - ${clinicAddress}`}
      className={`relative isolate rounded-2xl border border-gray-200 ${className}`}
    >
      <div
        ref={mapRef}
        className={`absolute inset-0 overflow-hidden rounded-[inherit] ${isLocked ? "pointer-events-none" : ""}`}
      />
      {showZoomControl && hasMarker && (
        <div
          className="absolute top-3 right-3 z-10 flex flex-col gap-2 text-gray-900"
        >
          <button
            type="button"
            aria-label="지도 확대"
            className="size-11 rounded-full border border-gray-300 bg-white/75 text-xl text-gray-900 shadow-sm backdrop-blur-sm hover:bg-white/85"
            onClick={() => zoomBy.current?.(-1)}
          >
            +
          </button>
          <button
            type="button"
            aria-label="지도 축소"
            className="size-11 rounded-full border border-gray-300 bg-white/75 text-xl text-gray-900 shadow-sm backdrop-blur-sm hover:bg-white/85"
            onClick={() => zoomBy.current?.(1)}
          >
            −
          </button>
        </div>
      )}
      {isLoaded && isTouchOrNarrow && (
        <button
          type="button"
          aria-label={isLocked ? "지도 움직이기" : "지도 고정"}
          aria-pressed={!isLocked}
          onClick={() => setIsUnlocked((prev) => !prev)}
          className={`absolute right-3 bottom-3 z-10 inline-flex size-11 items-center justify-center rounded-full border shadow-sm transition-colors motion-reduce:transition-none ${
            isLocked
              ? "border-gray-300 bg-white/75 text-[var(--foreground)] backdrop-blur-sm hover:bg-white/85"
              : "border-[var(--color-primary)]/80 bg-[var(--color-primary)]/75 text-white backdrop-blur-sm hover:bg-[var(--color-primary)]/85"
          }`}
        >
          {isLocked ? (
            <Move size={17} aria-hidden="true" />
          ) : (
            <Lock size={17} aria-hidden="true" />
          )}
        </button>
      )}
      {!isLoaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
          <svg className="mb-2 size-8 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
          </svg>
          <span className="text-sm">지도를 불러오는 중...</span>
        </div>
      )}
    </div>
  );
}
