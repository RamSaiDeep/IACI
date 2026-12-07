import Link from "next/link";
import Image from "next/image";
import ClimateIqButton from "./ClimateIqButton";

const highlights = [
  { value: "1991–2026", label: "Monthly coverage" },
  { value: "6", label: "Climate components" },
  { value: "780+", label: "Districts mapped" },
];

function AsteriskIcon({ className = "w-2 h-2" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <line x1="12" y1="4" x2="12" y2="20" />
      <line x1="5.07" y1="8" x2="18.93" y2="16" />
      <line x1="5.07" y1="16" x2="18.93" y2="8" />
    </svg>
  );
}

export default function Hero() {
  return (
    <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col justify-center py-10 sm:py-16 md:py-20">
      <div className="flex flex-col lg:flex-row items-center justify-between gap-10 lg:gap-14 w-full">
        <div className="flex flex-col items-start gap-6 sm:gap-7 max-w-3xl flex-1">
          <div className="inline-flex items-center gap-2 text-[10px] sm:text-xs font-bold tracking-widest uppercase text-accent">
            <span className="w-2 h-2 bg-accent rounded-full" />
            Sri Sathya Sai Institute of Actuaries
          </div>

          <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-[80px] font-semibold tracking-tight leading-[1.02] sm:leading-[0.95]">
            Indian&nbsp;&nbsp;Actuaries
            <br />
            Climate &nbsp;Index
          </h1>

          <div className="w-16 sm:w-20 h-[3px] bg-accent rounded-full" />

          <p className="text-sm sm:text-base text-foreground/70 leading-relaxed max-w-2xl">
            A standardized, reproducible measure of climate extremes across India — six hazard
            components, standardized against the 1991–2020 baseline and reported monthly for every
            state and district
            <span className="inline-block text-accent align-super ml-0.5">
              <AsteriskIcon className="w-2 h-2" />
            </span>
            .
          </p>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/explore"
              className="inline-flex items-center justify-center px-7 py-3.5 text-xs sm:text-sm font-bold tracking-widest uppercase text-white bg-accent hover:bg-accent-strong rounded-lg transition-all duration-300 hover:-translate-y-0.5 shadow-card hover:shadow-card-lg"
            >
              Explore the index
            </Link>
            <Link
              href="/analyze"
              className="inline-flex items-center justify-center px-7 py-3.5 text-xs sm:text-sm font-bold tracking-widest uppercase border border-foreground/15 hover:bg-foreground/5 rounded-lg transition-colors"
            >
              Compare regions
            </Link>
            <Link
              href="/india/about"
              className="inline-flex items-center justify-center px-7 py-3.5 text-xs sm:text-sm font-bold tracking-widest uppercase text-foreground/70 hover:text-foreground transition-colors"
            >
              About the Index →
            </Link>
          </div>

          <ClimateIqButton country="india" />

          <div className="flex items-center gap-1.5 text-xs text-foreground/60">
            <span>
              <span className="inline-block text-accent align-super mr-0.5">
                <AsteriskIcon className="w-2 h-2" />
              </span>
              Geographical Boundary:
            </span>
            <a
              href="https://onlinemaps.surveyofindia.gov.in/Digital_Product_Show.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:text-accent-strong underline underline-offset-4 transition-colors font-medium inline-flex items-center gap-1"
            >
              Survey of India
              <svg
                className="w-3 h-3 opacity-70"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </a>
          </div>

          <dl className="grid grid-cols-3 gap-4 sm:gap-8 pt-6 sm:pt-8 border-t border-foreground/10 w-full max-w-2xl">
            {highlights.map((item) => (
              <div key={item.label} className="flex flex-col gap-1">
                <dt className="sr-only">{item.label}</dt>
                <dd className="text-xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {item.value}
                </dd>
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-foreground/50">
                  {item.label}
                </span>
              </div>
            ))}
          </dl>
        </div>

        {/* Atma Nirbhar Bharat Logo - visible on desktop (lg:), hidden on mobile and tablet */}
        <div className="hidden lg:flex flex-col items-center justify-center flex-shrink-0 animate-rise">
          <div className="relative p-6 sm:p-8 rounded-3xl bg-surface border border-foreground/8 shadow-card hover:shadow-card-lg transition-all duration-300 flex flex-col items-center gap-3.5">
            <Image
              src="/badges/atmanirbhar-bharat-seal.png"
              alt="Atmanirbhar Bharat Logo"
              width={260}
              height={260}
              className="w-52 h-52 xl:w-64 xl:h-64 object-contain"
              priority
            />
            <span className="text-[11px] font-bold tracking-widest uppercase text-foreground/60 text-center">
              Atmanirbhar Bharat
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
