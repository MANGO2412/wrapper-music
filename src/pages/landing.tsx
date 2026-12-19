import { ArrowRight, Globe, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { AppBrand } from "@/components/layout/app-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsMobile } from "@/hooks/use-mobile";
import { version } from "../../package.json";

const assets = "/landing_assets";

const platforms = [
  { name: "Android", image: "Android.png", width: 51, height: 49 },
  { name: "Ios", image: "Apple_Inc.png", width: 43, height: 32 },
];

const features = [
  { title: "Sin Anuncio y Totalmente gratis", image: "bloqueador-de-anuncios 1.png" },
  { title: "Musica Ilimitada de tus generos favoritos.", image: "ilimitado 1.png" },
  { title: "Multiplataforma", image: "multiplataforma 1.png" },
  { title: "Escucha tu musica favorita sin interrupciones", image: "proceso 1.png" },
];

const slides = [
  { id: "interfaz", title: "Interfaz de usuario amigable" },
  { id: "playlists", title: "Personaliza tus playlists" },
  { id: "descargas", title: "Escucha tus canciones descargadas sin conexión" },
  { id: "biblioteca", title: "Tus playlists se guardan en este dispositivo" },
  { id: "sin-anuncios", title: "Escucha música gratis y sin anuncios" },
];

const slideDuration = 5_000;

const footerGroups = [
  {
    title: "ORGANIZACION",
    items: ["Sobre nosotros", "Contacta con nosotros", "Colaborar con nosotros", "Donar"],
  },
  {
    title: "AYUDA",
    items: ["Preguntas Frecuentes", "Reportes de un bug", "Manual de usuario"],
  },
];

export default function LandingPage() {
  const isMobile = useIsMobile();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isHovering, setIsHovering] = useState(false);
  const [hasSlideFocus, setHasSlideFocus] = useState(false);

  useEffect(() => {
    if (isHovering || hasSlideFocus) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!document.hidden && !reducedMotion.matches) {
        setCurrentSlide((index) => (index + 1) % slides.length);
      }
    }, slideDuration);

    return () => window.clearInterval(timer);
  }, [currentSlide, isHovering, hasSlideFocus]);

  return (
    <div className="landing bg-background text-foreground" lang="es">
      <header
        className="border-b border-border"
        onKeyDown={(event) => {
          if (event.key === "Escape" && isMenuOpen && menuToggle.current?.getClientRects().length) {
            setIsMenuOpen(false);
            menuToggle.current.focus();
          }
        }}
      >
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-x-6 md:py-4 lg:px-12">
          <div className="col-start-1 row-start-1">
            <AppBrand />
          </div>
          <Button
            ref={menuToggle}
            variant="outline"
            size="icon-lg"
            aria-expanded={isMenuOpen}
            aria-controls="landing-navigation"
            aria-label={isMenuOpen ? "Cerrar menú" : "Abrir menú"}
            className="col-start-2 row-start-1 min-h-11 min-w-11 md:hidden"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
          <nav
            id="landing-navigation"
            aria-label="Navegación principal"
            data-open={isMenuOpen}
            inert={isMobile && !isMenuOpen}
            className="col-span-2 row-start-2 grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-300 ease-out data-[open=true]:grid-rows-[1fr] data-[open=true]:opacity-100 md:contents md:opacity-100 motion-reduce:transition-none"
          >
            <div className="min-h-0 overflow-hidden md:contents">
              <ul className="mt-3 grid gap-1 text-white border-t border-border pt-3 text-sm font-bold  *:py-2 *:transition-colors *:hover:text-[#FD8B45] md:col-start-2 md:row-start-1 md:mt-0 md:flex md:gap-7 md:border-0 md:pt-0 md:*:py-0">
                <li>Documentacion</li>
                <li>Blog</li>
                <li>Preguntas Frecuentes</li>
              </ul>
              <Link
                to="/login"
                className={buttonVariants({ size: "lg", className: "text-white mt-4 min-h-11 w-full md:col-start-3 md:row-start-1 md:mt-0 md:min-h-9 md:w-auto md:justify-self-end" })}
              >
                Abrir app web
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </div>
          </nav>
        </div>
      </header>

      <main>
        <section aria-labelledby="landing-title" className="landing-hero border-b border-border">
          <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 py-8 sm:gap-10 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-16 lg:px-12 lg:py-24">
            <div className="flex min-w-0 flex-col items-center gap-5 text-center sm:gap-9">
              <h1 id="landing-title" className="max-w-2xl text-[clamp(1.625rem,6vw,2.25rem)] leading-tight font-bold tracking-tight text-balance sm:text-4xl xl:text-5xl">
                <span className="text-primary">WRAPPER MUSIC</span> es una aplicacion para reproducir y buscar musica atravez de internet.
              </h1>
              <p className="text-lg font-bold sm:text-2xl">
                VERSION <span className="text-primary">{version}</span>
              </p>

              <Card className="w-full max-w-xl">
                <CardContent>
                  <ul className="grid gap-2" aria-label="Plataformas">
                    {platforms.map(({ name, image, width, height }) => (
                      <li key={name} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2.5 sm:min-h-9">
                        <span className="flex items-center gap-2 font-medium">
                          <img
                            src={`${assets}/${image}`}
                            alt=""
                            width={width}
                            height={height}
                            className="size-6 object-contain"
                          />
                          {name}
                        </span>
                        <span className="text-primary">Proximamente</span>
                      </li>
                    ))}
                    <li>
                      <Separator />
                      <Link
                        to="/login"
                        aria-label="Web, visitame, click Aqui"
                        className={buttonVariants({ variant: "ghost", size: "lg", className: "mt-2 w-full max-sm:h-11" })}
                      >
                        <span className="flex w-full items-center justify-between gap-3">
                          <span className="flex items-center gap-2">
                            <span className="grid size-6 place-items-center text-primary">
                              <Globe aria-hidden="true" />
                            </span>
                            Web
                          </span>
                          <span className="text-primary">Abrir aplicacion web</span>
                        </span>
                      </Link>
                    </li>
                  </ul>
                </CardContent>
              </Card>
            </div>

            <img
              src={`${assets}/main_phone.png`}
              alt="Wrapper Music en un teléfono, con canciones, álbumes y controles de reproducción"
              width={472}
              height={855}
              fetchPriority="high"
              className="mx-auto h-auto w-full max-w-[clamp(11rem,54vw,15rem)] sm:max-w-[19rem] lg:max-w-[28rem]"
            />
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 pt-9 text-center sm:px-8 sm:pt-16 lg:px-12">
          <p className="text-lg leading-snug font-semibold text-balance sm:text-3xl lg:text-4xl">
            Escucha tu musica favorita y crea tu playlist en cualquier momento con{" "}
            <span className="text-primary">WRAPPER MUSIC</span>. Disponible como aplicacion web y proximamente en Android e iOS.
          </p>
        </div>

        <section aria-labelledby="landing-features" className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-10 sm:gap-12 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
          <h2 id="landing-features" className="text-center text-xl font-bold tracking-tight text-balance text-primary sm:text-4xl lg:text-5xl">
            CARACTERISTICAS DE WRAPPER MUSIC
          </h2>
          <ul className="grid gap-3 min-[380px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {features.map(({ title, image }) => (
              <li key={title}>
                <Card className="h-full">
                  <CardHeader className="flex items-center gap-4 min-[380px]:flex-col min-[380px]:text-center">
                    <img
                      src={`${assets}/${image}`}
                      alt=""
                      width={120}
                      height={120}
                      loading="lazy"
                      className="size-12 shrink-0 object-contain min-[380px]:size-14 sm:size-24"
                    />
                    <CardTitle>{title}</CardTitle>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-8 sm:pb-20 lg:px-12 lg:pb-24" aria-label="Explora Wrapper Music">
          <Card
            className="landing-carousel"
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setIsHovering(true);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") setIsHovering(false);
            }}
            onFocus={(event) => setHasSlideFocus(event.target.matches('[role="tab"], [role="tabpanel"]'))}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setHasSlideFocus(false);
            }}
          >
            <CardContent>
              <Tabs
                value={currentSlide}
                onValueChange={(value) => {
                  if (typeof value === "number") setCurrentSlide(value);
                }}
                className="items-center"
              >
                <div className="grid w-full max-w-4xl">
                  {slides.map(({ id, title }, index) => (
                    <TabsContent
                      key={id}
                      value={index}
                      className="landing-carousel-panel col-start-1 row-start-1 grid min-w-0 items-center gap-3 px-2 pt-3 text-center focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[0.85fr_1fr] sm:gap-10 sm:px-8 sm:pt-8 sm:text-left"
                    >
                      <img
                        src={`${assets}/phone.png`}
                        alt=""
                        width={262}
                        height={521}
                        loading="lazy"
                        className="mx-auto h-auto w-full max-w-[clamp(7.75rem,36vw,10.5rem)] sm:max-w-52"
                      />
                      <div className="flex min-h-20 items-center justify-center sm:min-h-24 sm:justify-start">
                        <h2 className="text-xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
                          {title}
                        </h2>
                      </div>
                    </TabsContent>
                  ))}
                </div>
                <TabsList variant="line" className="landing-carousel-controls" aria-label="Diapositivas" activateOnFocus={false}>
                  {slides.map(({ id, title }, index) => (
                    <TabsTrigger key={id} value={index} aria-label={title}>
                      <span className="landing-carousel-dot" aria-hidden="true" />
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:gap-8 sm:px-8 sm:py-12 lg:px-12">
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 text-sm sm:grid-cols-4 sm:gap-x-8 sm:gap-y-8">
            <div className="col-span-2 flex flex-col items-start gap-2 sm:col-span-1">
              <p className="text-xl leading-tight font-bold">WRAPPER MUSIC</p>
              <p className="text-white italic [-webkit-text-stroke:4px_#991b1b] [paint-order:stroke_fill]">Por CyberSyn</p>
            </div>
            {footerGroups.map(({ title, items }) => (
              <div key={title} className="flex flex-col gap-3">
                <h2 className="font-semibold">{title}</h2>
                <ul className="grid gap-2 text-muted-foreground">
                  {items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            ))}
            <div className="col-span-2 flex flex-col gap-3 sm:col-span-1">
              <h2 className="font-semibold">REDES SOCIALES:</h2>
              <ul className="flex items-center gap-4">
                <li><img src={`${assets}/instagram.png`} alt="Instagram" width={43} height={50} loading="lazy" className="size-6 object-contain" /></li>
                <li><img src={`${assets}/Twitter.png`} alt="X" width={43} height={43} loading="lazy" className="size-6 object-contain" /></li>
              </ul>
            </div>
          </div>
          <div className="grid gap-3 text-sm text-muted-foreground">
            <p>Terminos y condiciones</p>
            <Separator />
            <p>@2026 Derechos reservador por Wrapper Music</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
