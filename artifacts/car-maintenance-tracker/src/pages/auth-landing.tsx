import { Link } from 'wouter';
import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, CarFront, Check, ChevronDown, CircleDollarSign, Droplets, Gauge, Moon, Sun, Wrench } from 'lucide-react';
import { useI18n, type Locale } from '@/i18n';
import { useTheme } from '@/theme';

export function AuthLandingPage() {
  const { t, locale, setLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const ThemeIcon = theme === 'light' ? Moon : Sun;
  const themeLabel = theme === 'light' ? t('theme.switchToDark') : t('theme.switchToLight');

  return (
    <main className="texture min-h-[100dvh] overflow-hidden bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <div className="relative">
        <header className="relative z-10 mx-auto flex max-w-[1280px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <Link href="/" className="group flex items-center gap-3" data-testid="link-auth-brand">
            <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[hsl(var(--primary))] text-[hsl(var(--accent))] transition-transform group-hover:-rotate-3">
              <CarFront size={21} strokeWidth={2.2} />
            </span>
            <span>
              <strong className="block font-[var(--app-font-serif)] text-[16px] leading-tight tracking-[-.04em]">{t('brand.name')}</strong>
              <span className="mono text-[9px] uppercase tracking-[.19em] text-[hsl(var(--muted-foreground))]">{t('brand.tagline')}</span>
            </span>
          </Link>

          <nav aria-label={t('auth.navigationLabel')} className="flex items-center gap-2 sm:gap-3">
            <a href="#how-it-works" className="hidden px-3 py-2 text-sm text-[hsl(var(--muted-foreground))] transition hover:text-[hsl(var(--foreground))] sm:inline-flex" data-testid="link-how-it-works">{t('auth.navHow')}</a>
            <label className="relative flex h-10 items-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] pl-3 pr-8 text-xs font-semibold">
              <span className="sr-only">{t('language.label')}</span>
              <select aria-label={t('language.label')} data-testid="select-auth-language" value={locale} onChange={event => setLocale(event.target.value as Locale)} className="cursor-pointer appearance-none bg-transparent outline-none">
                <option value="en">{t('language.english')}</option>
                <option value="pl">{t('language.polish')}</option>
              </select>
              <ChevronDown aria-hidden="true" size={13} className="pointer-events-none absolute right-3 text-[hsl(var(--muted-foreground))]" />
            </label>
            <button type="button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} data-testid="button-auth-theme" className="grid h-10 w-10 place-items-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))]">
              <ThemeIcon size={16} />
            </button>
            <Link href="/sign-in" data-testid="link-auth-sign-in" className="hidden rounded-full px-3 py-2 text-sm font-semibold transition hover:text-[hsl(var(--chart-3))] sm:inline-flex">{t('auth.signIn')}</Link>
            <Link href="/sign-up" data-testid="link-auth-sign-up-nav" className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--primary))] px-4 py-2.5 text-xs font-bold text-[hsl(var(--primary-foreground))] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] sm:text-sm">
              {t('auth.getStarted')} <ArrowUpRight size={15} />
            </Link>
          </nav>
        </header>

        <section className="relative mx-auto grid max-w-[1280px] items-center gap-12 px-5 pb-20 pt-10 sm:px-8 sm:pb-28 sm:pt-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-10 lg:px-12 lg:pb-32 lg:pt-16">
          <div className="relative z-[1] max-w-[560px]">
            <div className="fade-up inline-flex items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))]/80 px-3 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--chart-3))]" />
              <span className="mono text-[9px] uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">{t('auth.eyebrow')}</span>
            </div>
            <h1 className="fade-up-2 mt-7 max-w-[620px] font-[var(--app-font-serif)] text-[clamp(3.15rem,8vw,6.6rem)] font-semibold leading-[.94] tracking-[-.075em]">
              {t('auth.heroTitle')} <span className="relative inline-block text-[hsl(var(--chart-3))]">{t('auth.heroAccent')}<span className="absolute -bottom-1 left-0 h-[3px] w-[88%] rounded-full bg-[hsl(var(--accent))]" /></span>
            </h1>
            <p className="fade-up-3 mt-7 max-w-[450px] text-base leading-7 text-[hsl(var(--muted-foreground))] sm:text-lg sm:leading-8">{t('auth.heroBody')}</p>
            <div className="fade-up-3 mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/sign-up" data-testid="link-auth-create-account" className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[hsl(var(--primary))] px-6 text-sm font-bold text-[hsl(var(--primary-foreground))] transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))]">
                {t('auth.createAccount')} <ArrowRight size={16} />
              </Link>
              <Link href="/sign-in" data-testid="link-auth-existing-account" className="inline-flex min-h-12 items-center justify-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-6 text-sm font-semibold transition hover:border-[hsl(var(--primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))]">
                {t('auth.alreadyHaveAccount')}
              </Link>
            </div>
            <p className="mt-5 max-w-md text-xs leading-5 text-[hsl(var(--muted-foreground))]" data-testid="text-first-account-note">{t('auth.firstAccountNote')}</p>
            <a href="#how-it-works" data-testid="link-scroll-details" className="mt-11 inline-flex items-center gap-2 text-xs font-semibold text-[hsl(var(--muted-foreground))] transition hover:text-[hsl(var(--foreground))]">
              <span className="grid h-8 w-8 place-items-center rounded-full border border-[hsl(var(--border))]"><ArrowDown size={14} /></span>{t('auth.discover')}
            </a>
          </div>

          <div className="relative mx-auto w-full max-w-[630px] lg:ml-auto">
            <div aria-hidden="true" className="absolute -right-20 -top-20 h-[370px] w-[370px] rounded-full border border-[hsl(var(--chart-3))]/15 sm:-right-10 sm:-top-16 sm:h-[500px] sm:w-[500px]" />
            <div aria-hidden="true" className="absolute -right-8 -top-8 h-[280px] w-[280px] rounded-full border border-[hsl(var(--accent))]/30 sm:-right-1 sm:-top-4 sm:h-[400px] sm:w-[400px]" />
            <div className="relative rounded-[28px] border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-3 shadow-[0_28px_90px_rgba(27,42,51,.12)] sm:rounded-[34px] sm:p-5">
              <div className="overflow-hidden rounded-[20px] bg-[hsl(var(--secondary))]/55 p-5 sm:rounded-[25px] sm:p-7">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="mono text-[9px] uppercase tracking-[.19em] text-[hsl(var(--muted-foreground))]">{t('auth.previewLabel')}</p>
                    <h2 className="mt-2 font-[var(--app-font-serif)] text-2xl font-semibold tracking-[-.05em] sm:text-[30px]">{t('auth.previewCar')}</h2>
                    <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('auth.previewMeta')}</p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[hsl(var(--accent))]/35 text-[hsl(var(--primary))]"><CarFront size={21} /></span>
                </div>
                <div className="relative mt-6 flex h-[155px] items-center justify-center overflow-hidden rounded-[20px] bg-[hsl(var(--primary))] sm:h-[190px]">
                  <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[48%] bg-[hsl(var(--sidebar))]/30" />
                  <div aria-hidden="true" className="absolute left-[9%] top-0 h-[140%] w-[30%] -translate-y-[16%] rotate-[33deg] border-x border-[hsl(var(--sidebar-foreground))]/15" />
                  <div aria-hidden="true" className="absolute right-[7%] top-0 h-[140%] w-[25%] -translate-y-[21%] -rotate-[28deg] border-x border-[hsl(var(--sidebar-foreground))]/15" />
                  <div aria-hidden="true" className="absolute bottom-[22%] left-1/2 h-[1px] w-[66%] -translate-x-1/2 border-t border-dashed border-[hsl(var(--accent))]/75" />
                  <div className="relative z-[1] w-[72%] max-w-[320px] text-[hsl(var(--accent))]">
                    <svg viewBox="0 0 420 130" role="img" aria-label={t('auth.carIllustrationAlt')} className="w-full drop-shadow-[0_15px_18px_rgba(0,0,0,.22)]">
                      <path d="M66 84 82 53c5-10 14-17 25-19l73-12c14-2 28 1 39 9l43 30 46 8c13 2 22 12 24 25l3 17H58l2-17c1-5 2-8 6-10Z" fill="currentColor" />
                      <path d="m122 41 58-10c12-2 23 0 32 6l34 24H104l10-15c2-3 5-5 8-5Z" fill="hsl(var(--primary))" opacity=".82" />
                      <path d="m221 39 31 22h-27V39Z" fill="hsl(var(--primary))" opacity=".82" />
                      <path d="M66 84c9-5 23-8 39-8h207c12 0 21 4 28 10" fill="none" stroke="hsl(var(--primary))" strokeOpacity=".35" strokeWidth="3" />
                      <circle cx="116" cy="108" r="19" fill="hsl(var(--sidebar))" /><circle cx="116" cy="108" r="8" fill="hsl(var(--muted-foreground))" />
                      <circle cx="304" cy="108" r="19" fill="hsl(var(--sidebar))" /><circle cx="304" cy="108" r="8" fill="hsl(var(--muted-foreground))" />
                      <path d="M66 90h19m241 1h15" stroke="hsl(var(--accent))" strokeWidth="5" strokeLinecap="round" />
                    </svg>
                  </div>
                  <span className="mono absolute bottom-3 left-4 text-[8px] uppercase tracking-[.2em] text-[hsl(var(--primary-foreground))]/45">{t('auth.previewIllustrationCaption')}</span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                  <PreviewStat icon={Gauge} title={t('auth.statMileage')} value={t('auth.statMileageValue')} />
                  <PreviewStat icon={Wrench} title={t('auth.statService')} value={t('auth.statServiceValue')} />
                  <PreviewStat icon={CircleDollarSign} title={t('auth.statCosts')} value={t('auth.statCostsValue')} />
                </div>
              </div>
              <div className="absolute -left-3 top-[42%] hidden w-[185px] rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-3 shadow-[0_15px_40px_rgba(27,42,51,.12)] sm:block lg:-left-8">
                <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[hsl(var(--chart-3))]/15 text-[hsl(var(--chart-3))]"><Droplets size={14} /></span><span className="mono text-[8px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">{t('auth.recentFillup')}</span><Check size={13} className="ml-auto text-[hsl(var(--chart-3))]" /></div>
                <p className="mt-2 text-xs font-semibold">{t('auth.recentFillupDetail')}</p>
                <p className="mt-1 text-[10px] text-[hsl(var(--muted-foreground))]">{t('auth.recentFillupDate')}</p>
              </div>
              <div className="absolute -right-2 bottom-[12%] hidden rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] px-4 py-3 shadow-[0_15px_40px_rgba(27,42,51,.12)] sm:block lg:-right-6">
                <div className="flex items-center gap-2 text-[hsl(var(--chart-3))]"><CalendarDays size={14} /><span className="mono text-[8px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">{t('auth.nextService')}</span></div>
                <p className="mt-1.5 text-xs font-semibold">{t('auth.nextServiceDetail')}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section id="how-it-works" className="border-y border-[hsl(var(--border))] bg-[hsl(var(--card))]/55">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.76fr_1.24fr] lg:gap-20 lg:px-12 lg:py-24">
          <div>
            <p className="mono text-[10px] uppercase tracking-[.2em] text-[hsl(var(--chart-3))]">{t('auth.sectionEyebrow')}</p>
            <h2 className="mt-4 max-w-md font-[var(--app-font-serif)] text-4xl font-semibold leading-[1.02] tracking-[-.06em] sm:text-5xl">{t('auth.sectionTitle')}</h2>
            <p className="mt-5 max-w-sm text-sm leading-6 text-[hsl(var(--muted-foreground))]">{t('auth.sectionBody')}</p>
          </div>
          <div className="grid gap-7 sm:grid-cols-3">
            <Feature icon={CarFront} index="01" title={t('auth.featureVehicleTitle')} text={t('auth.featureVehicleBody')} />
            <Feature icon={Wrench} index="02" title={t('auth.featureServiceTitle')} text={t('auth.featureServiceBody')} />
            <Feature icon={CircleDollarSign} index="03" title={t('auth.featureCostTitle')} text={t('auth.featureCostBody')} />
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1280px] items-center gap-8 px-5 py-16 sm:px-8 sm:py-20 md:grid-cols-[1fr_auto] lg:px-12 lg:py-24">
        <div className="max-w-2xl">
          <p className="mono text-[10px] uppercase tracking-[.2em] text-[hsl(var(--muted-foreground))]">{t('auth.ownershipEyebrow')}</p>
          <h2 className="mt-3 font-[var(--app-font-serif)] text-3xl font-semibold tracking-[-.055em] sm:text-4xl">{t('auth.ownershipTitle')}</h2>
          <p className="mt-4 max-w-xl text-sm leading-6 text-[hsl(var(--muted-foreground))]" data-testid="text-record-ownership">{t('auth.ownershipBody')}</p>
        </div>
        <div className="max-w-[350px] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))]/50 p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[hsl(var(--chart-3))]/15 text-[hsl(var(--chart-3))]"><Check size={17} /></span>
            <div><p className="text-sm font-semibold">{t('auth.ownershipCalloutTitle')}</p><p className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">{t('auth.ownershipCalloutBody')}</p></div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[hsl(var(--border))]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-5 py-6 text-xs text-[hsl(var(--muted-foreground))] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <div className="flex items-center gap-2"><CarFront size={15} className="text-[hsl(var(--chart-3))]" /><span>{t('auth.footerNote')}</span></div>
          <Link href="/sign-in" data-testid="link-auth-footer-sign-in" className="inline-flex items-center gap-1 font-semibold text-[hsl(var(--foreground))] hover:text-[hsl(var(--chart-3))]">{t('auth.signIn')} <ArrowRight size={13} /></Link>
        </div>
      </footer>
    </main>
  );
}

function PreviewStat({ icon: Icon, title, value }: { icon: typeof Gauge; title: string; value: string }) {
  return <div className="min-w-0 rounded-xl border border-[hsl(var(--border))]/70 bg-[hsl(var(--card))]/70 p-2.5 sm:p-3">
    <div className="flex items-center gap-1.5 text-[hsl(var(--muted-foreground))]"><Icon size={12} /><span className="truncate text-[9px]">{title}</span></div>
    <p className="mt-2 truncate font-[var(--app-font-serif)] text-sm font-semibold tracking-[-.03em] sm:text-base">{value}</p>
  </div>;
}

function Feature({ icon: Icon, index, title, text }: { icon: typeof CarFront; index: string; title: string; text: string }) {
  return <article className="border-t border-[hsl(var(--border))] pt-5">
    <div className="flex items-center justify-between"><span className="mono text-[9px] tracking-[.18em] text-[hsl(var(--muted-foreground))]">{index}</span><Icon size={17} strokeWidth={1.8} className="text-[hsl(var(--chart-3))]" /></div>
    <h3 className="mt-5 font-[var(--app-font-serif)] text-xl font-semibold tracking-[-.04em]">{title}</h3>
    <p className="mt-2 text-sm leading-6 text-[hsl(var(--muted-foreground))]">{text}</p>
  </article>;
}
