import { observer } from "mobx-react-lite";
import { cookieConsentStore } from "@/modules/legal";
import { useEntrance } from "./useLandingMotion";
import "./hero-preview.css";

// React 18 forwards the native lowercase priority attribute.
const heroPriority = { fetchpriority: "high" } as const;

// Original artwork from NECTO-Figma/recursos/dashboard, in the export's coordinate space.
const activityLine = "M0.214602 87.4592C36.9965 80.9202 31.2749 53.1294 68.8742 58.8511C106.473 64.5727 108.108 81.7376 139.169 52.3121C170.229 22.8865 182.489 31.8777 201.289 17.9823C220.089 4.08688 236.436 49.0426 258.505 24.5213C280.575 -1.38767e-06 294.47 20.4344 294.47 20.4344";
const conversationIcon = "M17.5 10C17.5 11.7681 16.7976 13.4638 15.5474 14.714C14.2971 15.9643 12.6014 16.6667 10.8333 16.6667H4.16667L1.66667 18.3333L2.66667 14.1667C2.39308 13.1927 2.31401 12.1744 2.43397 11.1698C2.55393 10.1653 2.87057 9.19425 3.36582 8.3121C3.86106 7.42994 4.52521 6.65397 5.32035 6.02848C6.11548 5.403 7.02603 4.94025 8 4.66667C8.97397 4.39308 9.99229 4.31401 10.9968 4.43397C12.0013 4.55393 12.9724 4.87057 13.8546 5.36582C14.7367 5.86106 15.5127 6.52521 16.1382 7.32035C16.7637 8.11548 17.2264 9.02603 17.5 10Z";
const heights = [22, 32, 20, 40, 49];

export const HeroPreview = observer(function HeroPreview() {
  const scene = useEntrance<HTMLElement>(.7, { blocked: cookieConsentStore.bannerOpen });

  return (
    <figure ref={scene} className="lp-preview lp-preview--hero">
      <img
        {...heroPriority}
        data-motion-target
        src="/images/landing/dashboard/composition.webp"
        srcSet="/images/landing/dashboard/composition-small.webp 480w, /images/landing/dashboard/composition.webp 805w"
        sizes="(max-width: 800px) 88vw, 805px"
        width={805}
        height={594}
        alt="Vista ilustrativa del dashboard de Necto con tarjetas de conversaciones, ventas y usuarios"
        decoding="async"
      />
      <svg className="lp-hero-layers" viewBox="0 0 805 594" aria-hidden="true">
        <defs>
          <linearGradient id="lp-hero-area" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#ff6b22" stopOpacity=".28" />
            <stop offset="1" stopColor="#ff6b22" stopOpacity="0" />
          </linearGradient>
          <clipPath id="lp-hero-sales-edge">
            <path d="M0 0H805V120H637V98H482V120H0Z" />
          </clipPath>
        </defs>
        {/* Replace the painted regions only while the scene runs. */}
        <rect x="172" y="298" width="295" height="105" fill="white" />
        <g transform="translate(177 298) scale(.969 .97)">
          <path className="lp-hero-area" d={`${activityLine} V102.172 H0 Z`} fill="url(#lp-hero-area)" />
          <path className="lp-hero-line" d={activityLine} fill="none" stroke="#ff6b22" strokeWidth="2.452" pathLength="1" />
        </g>
        <g transform="translate(510 427) rotate(1.936)">
          <rect x="-5" y="-57" width="94" height="63" fill="white" />
          {heights.map((height, index) => (
            <path
              className="lp-hero-bar"
              key={height}
              d={`M${index * 18} 0 v-${height - 4} q0 -4 4 -4 h4 q4 0 4 4 V0 Z`}
              fill={index === heights.length - 1 ? "#ff6b22" : "#b9eefa"}
              style={{ animationDelay: `${160 + index * 140}ms` }}
            />
          ))}
        </g>
        {/* Top rim behind the notification, normally flattened into the WebP. */}
        <path fill="#173650" d="M75 116 Q76 102 91 102 L650 86 V94 L91 109 Q84 109 81 116Z" />
        <path fill="white" d="M82 116 Q84 109 91 109 L650 93 V99 L85 118Z" />
        <path fill="white" d="M482 101 Q482 85 496 85 H623 Q637 85 637 101Z" />
        <g clipPath="url(#lp-hero-sales-edge)">
          <g className="lp-hero-notice">
            <rect x="37" width="611" height="113" rx="14" fill="white" fillOpacity=".94" />
            <circle cx="342.5" cy="33" r="20" fill="#e6f9ff" />
            <path transform="translate(332.5 23)" d={conversationIcon} fill="none" stroke="#168ab1" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <text x="342.5" y="79" textAnchor="middle" fill="#102b4e" fontSize="12" fontWeight="700">Nueva conversación</text>
            <text x="342.5" y="96" textAnchor="middle" fill="#738397" fontSize="10">Respondida en 1 min</text>
          </g>
        </g>
      </svg>
    </figure>
  );
});
