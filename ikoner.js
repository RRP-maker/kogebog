// Kogebogs egne ikoner: blækstreg i kladdehæftets stil med en flade af farve bagved.
// Streg = currentColor (blæk), flader = --i1 / --i2 (med rollerne --ik-* som reserve, se style.css).
const Ikoner = (() => {
  // viewBox 24 x 24. Hver ikon er indmaden af en SVG.
  const D = {
    gryde: `<path d="M5 10h14v4.5a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z" fill="var(--i1,var(--ik-gryde))"/><path d="M3.5 10h17"/><path d="M5 8.5q7-5 14 0"/><circle cx="12" cy="5.2" r="1.1" fill="var(--i2,var(--ik-smoer))"/><path d="M9.5 14.2v.8M14.5 14.2v.8"/><path d="M11 16.4q1 .9 2 0"/>`,
    paere: `<path d="M12 3.5a5.5 5.5 0 0 0-3.2 10c.5.4.8 1 .8 1.6v.4h4.8v-.4c0-.6.3-1.2.8-1.6A5.5 5.5 0 0 0 12 3.5z" fill="var(--i1,var(--ik-smoer))"/><path d="M9.8 18.2h4.4M10.6 20.5h2.8"/><path d="M12 7.5v3"/>`,
    tag: `<path d="M4 12.5V5a1 1 0 0 1 1-1h7.5l7.5 7.5-8.5 8.5z" fill="var(--i1,var(--ik-smoer))"/><circle cx="8.5" cy="8.5" r="1.3"/>`,
    flag: `<path d="M6 21V4"/><path d="M6 4.5h11l-2.5 4 2.5 4H6z" fill="var(--i1,var(--ik-rosa))"/><circle cx="6" cy="3.6" r="1" fill="var(--i2,var(--ik-smoer))"/>`, // Anmeld
    kurv: `<path d="M3.5 10h17l-1.6 8.6a1.5 1.5 0 0 1-1.5 1.2H6.6a1.5 1.5 0 0 1-1.5-1.2z" fill="var(--i1,var(--ik-rosa))"/><path d="M8 10l3-5.5M16 10l-3-5.5"/><path d="M9 13.5v3.5M12 13.5v3.5M15 13.5v3.5"/>`,
    gnist: `<path d="M10 3.5l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" fill="var(--i1,var(--ik-smoer))"/><path d="M18 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="var(--i2,var(--ik-rosa))"/>`,
    blyant: `<path d="M4 20l1-4.5L15.8 4.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z" fill="var(--i1,var(--ik-smoer))"/><path d="M14.3 6.2l3.5 3.5M4 20l4.5-1-3.5-3.5z"/>`,
    ur: `<circle cx="12" cy="13.5" r="7" fill="var(--i1,var(--ik-mynte))"/><path d="M9.5 3.5h5M12 3.5v3M18.5 7l1.2-1.2"/><path d="M12 13.5V9.8M12 13.5l2.6 1.6"/>`,
    stjerne: `<path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.5l-5.1 2.9L8 13.6l-4.3-4 5.8-.7z" fill="var(--i1,var(--ik-guld))"/>`,
    stjerne0: `<path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.5l-5.1 2.9L8 13.6l-4.3-4 5.8-.7z" fill="none"/>`,
    kamera: `<path d="M3.5 8.5a1.5 1.5 0 0 1 1.5-1.5h2.2l1.3-2h7l1.3 2H19a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" fill="var(--i1,var(--ik-himmel))"/><circle cx="12" cy="13" r="3.4" fill="var(--i2,var(--ik-papir))"/>`,
    gulerod: `<path d="M16.5 8.5 6.2 19.4a1.2 1.2 0 0 1-2-1.2L8.5 7.5a5 5 0 0 1 8 1z" fill="var(--i1,var(--ik-orange))"/><path d="M9.5 11l1.8.6M7.8 14.5l1.8.6"/><path d="M15 9.2l3-4.7M16.6 8.6l4.2-2.2M14.2 7.4l1.6-4"/>`,
    kalender: `<rect x="4" y="5.5" width="16" height="14.5" rx="2.5" fill="var(--i1,var(--ik-mynte))"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17h.01M12 17h.01" stroke-width="2.2"/>`,
    hus: `<path d="M5.5 11v8a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-8" fill="var(--i1,var(--ik-smoer))"/><path d="M3 12l9-8 9 8"/><path d="M10 20.5v-4.8a2 2 0 0 1 4 0v4.8" fill="var(--i2,var(--ik-papir))"/>`,
    genindlaes: `<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none"/><path d="M18.5 3v4.5H14" fill="none"/>`,
    tandhjul: `<path d="M9.87 5.12L10.41 2.74L13.59 2.74L14.13 5.12L15.36 5.63L17.43 4.32L19.68 6.57L18.37 8.64L18.88 9.87L21.26 10.41L21.26 13.59L18.88 14.13L18.37 15.36L19.68 17.43L17.43 19.68L15.36 18.37L14.13 18.88L13.59 21.26L10.41 21.26L9.87 18.88L8.64 18.37L6.57 19.68L4.32 17.43L5.63 15.36L5.12 14.13L2.74 13.59L2.74 10.41L5.12 9.87L5.63 8.64L4.32 6.57L6.57 4.32L8.64 5.63z" fill="var(--i1,var(--ik-himmel))"/><circle cx="12" cy="12" r="3" fill="var(--i2,var(--ik-papir))"/>`,
    laas: `<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="var(--i1,var(--ik-smoer))"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><path d="M12 14.6v2" stroke-width="2"/>`,
    laasop: `<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="var(--i1,var(--ik-mynte))"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.7-1.5"/><path d="M12 14.6v2" stroke-width="2"/>`,
    tjek: `<path d="M5 12.8l4.2 4.2L19 7.2" stroke-width="2.4"/>`,
    pause: `<rect x="6.2" y="5" width="3.8" height="14" rx="1.4" fill="var(--i1,var(--ik-smoer))"/><rect x="14" y="5" width="3.8" height="14" rx="1.4" fill="var(--i1,var(--ik-smoer))"/>`,
    hent: `<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>`,
    // Runde knapper (opdatering 4a): Fortryd og Gentag (pil A «Krog», godkendt i 4a-1), Slet, Luk, Tilbage og Hjælp
    fortryd: `<g stroke-width="2"><path d="M9 4 4.5 8.5 9 13"/><path d="M4.5 8.5H14a5.5 5.5 0 0 1 0 11h-3.5"/></g>`,
    gentag: `<g stroke-width="2" transform="matrix(-1 0 0 1 24 0)"><path d="M9 4 4.5 8.5 9 13"/><path d="M4.5 8.5H14a5.5 5.5 0 0 1 0 11h-3.5"/></g>`,
    slet: `<path d="M6 7.5h12l-1 11.5a1.8 1.8 0 0 1-1.8 1.6H8.8A1.8 1.8 0 0 1 7 19z" fill="var(--i1,none)"/><path d="M4 7.5h16M9.5 7.5V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2.3M10 11v6M14 11v6"/>`,
    fjern: `<path d="M6.5 12h11" stroke-width="2.6"/>`, // Fjern fra en liste (tingen findes stadig). × er kun Luk.
    luk: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke-width="2.2"/>`,
    tilbage: `<path d="M14.5 5.5 8 12l6.5 6.5" stroke-width="2.4"/>`,
    frem: `<path d="M9.5 5.5 16 12l-6.5 6.5" stroke-width="2.4"/>`,
    hjaelp: `<path d="M9 9.2a3 3 0 1 1 4.4 2.6c-.9.5-1.4 1.2-1.4 2.2v.6" stroke-width="2.2"/><circle cx="12" cy="18.2" r="1.2" fill="currentColor" stroke="none"/>`,
    // Navigationsbjælkens tilstande (opdatering 4b): Tilføj, Annuller, Designer, fuld og lille skærm
    plus: `<path d="M12 5.5v13M5.5 12h13" stroke-width="2.4"/>`,
    annuller: `<circle cx="12" cy="12" r="7.5" fill="var(--i1,none)"/><path d="M6.8 17.2 17.2 6.8" stroke-width="2"/>`,
    designer: `<path d="M12 3.8c-4.7 0-8.3 3.4-8.3 7.8 0 4 3.1 7.6 6.8 7.6 1.4 0 1.9-.8 1.6-1.9-.4-1.4.4-2.6 1.9-2.6h2c2.4 0 4.3-1.4 4.3-4C20.3 6.6 16.8 3.8 12 3.8z" fill="var(--i1,var(--ik-smoer))"/><circle cx="8" cy="11" r="1.3" fill="var(--i2,var(--ik-rosa))"/><circle cx="11" cy="7.6" r="1.3" fill="var(--i2,var(--ik-mynte))"/><circle cx="15.4" cy="8.3" r="1.3" fill="var(--i2,var(--ik-himmel))"/>`,
    fuldskaerm: `<path d="M4.5 9.5v-5h5M14.5 4.5h5v5M19.5 14.5v5h-5M9.5 19.5h-5v-5" stroke-width="2"/>`,
    lilleskaerm: `<path d="M9.5 4.5v5h-5M19.5 9.5h-5v-5M14.5 19.5v-5h5M4.5 14.5h5v5" stroke-width="2"/>`,
    deltrin:`<path d="M6 5v8a2 2 0 0 0 2 2h10M14.5 11.5 18 15l-3.5 3.5"/>`,
    // Nye sider (udkast 2, fase 7 i 2.56.0): godkendt af Rasmus 14. dec.
    brev: `<rect x="3.5" y="6" width="17" height="12.5" rx="2.5" fill="var(--i1,var(--ik-smoer))"/><path d="M4.5 7.5l7.5 5.8 7.5-5.8"/>`,
    byt: `<path d="M5 9h13M15 6l3 3-3 3M19 15H6M9 12l-3 3 3 3"/>`,
    gitter: `<rect x="4" y="4" width="7" height="7" rx="2" fill="var(--i1,var(--ik-gryde))"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2" fill="var(--i1,var(--ik-gryde))"/>`,
    hylder: `<rect x="3.5" y="4.5" width="5" height="6" rx="1.5" fill="var(--i1,var(--ik-gryde))"/><rect x="9.5" y="4.5" width="5" height="6" rx="1.5"/><path d="M15.5 4.5h3a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3"/><rect x="3.5" y="13.5" width="5" height="6" rx="1.5"/><rect x="9.5" y="13.5" width="5" height="6" rx="1.5" fill="var(--i1,var(--ik-gryde))"/><path d="M15.5 13.5h3a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3"/>`,
    link: `<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`,
    liste: `<path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4.5" cy="6.5" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="17.5" r="1.2" fill="currentColor"/>`,
    skaal: `<path d="M3.5 11.5h17a8.5 7.5 0 0 1-17 0z" fill="var(--i1,var(--ik-mynte))"/><path d="M8 11.5q-.5-4 3-5.5M12.5 11.5q1-3.8 4.5-4"/><path d="M9 19.5h6"/>`,
    soeg: `<circle cx="10.5" cy="10.5" r="6" fill="var(--i1,var(--ik-himmel))"/><path d="M15 15l5 5"/>`,
    venner: `<circle cx="15.5" cy="8" r="2.8" fill="var(--i2,var(--ik-mynte))"/><path d="M13.5 13.6c.6-.2 1.3-.3 2-.3 3 0 5 1.8 5.5 5.2"/><circle cx="9" cy="9" r="3.4" fill="var(--i1,var(--ik-himmel))"/><path d="M3 20c.5-3.8 2.9-5.6 6-5.6s5.5 1.8 6 5.6z" fill="var(--i1,var(--ik-himmel))"/>`,
    verden: `<circle cx="12" cy="12" r="8.5" fill="var(--i1,var(--ik-himmel))"/><path d="M3.5 12h17M12 3.5c-3 3-3 14 0 17M12 3.5c3 3 3 14 0 17"/>`,
    // Profilikoner (profiler og husstande, fase 5): farm, køkken og bageri. Alle har et navn i PROFIL nedenfor.
    person: `<circle cx="12" cy="8.5" r="3.6" fill="var(--i1,var(--ik-himmel))"/><path d="M5 20c.6-4 3.4-6 7-6s6.400 2 7 6z" fill="var(--i1,var(--ik-himmel))"/>`,
    kage: `<path d="M5 12h14v6.500a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 18.500z" fill="var(--i1,var(--ik-rosa))"/><path d="M5 12q1.750-2.200 3.500 0t3.500 0 3.500 0 3.500 0" fill="var(--i2,var(--ik-papir))"/><path d="M12 9.500V6.500"/><path d="M12 6.200q-1.300-1.200 0-2.600 1.300 1.400 0 2.600z" fill="var(--ik-smoer)"/>`,
    broed: `<path d="M4 12.500a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4V18a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18z" fill="var(--i1,var(--ik-orange))"/><path d="M9 11.500l1.500 2.500M13 11l1.500 2.500"/>`,
    croissant: `<path d="M3.500 16c0-5 3.800-9 8.500-9s8.500 4 8.500 9l-3 1.500-2-2-3.500 2-3.500-2-2 2z" fill="var(--i1,var(--ik-orange))"/><path d="M9 8.500l1.500 5M15 8.500l-1.500 5M12 7.200v6"/>`,
    aeg: `<path d="M12 3.500c3.400 0 6 5.200 6 9.300a6 6 0 0 1-12 0c0-4.100 2.600-9.300 6-9.300z" fill="var(--i1,var(--ik-papir))"/><path d="M9.500 14.500a2.800 2.800 0 0 0 2.500 2"/>`,
    ko: `<path d="M8 7.500C7.200 5.500 5.800 5 4.600 5.300M16 7.500c.8-2 2.200-2.500 3.400-2.200"/><ellipse cx="4.500" cy="10.800" rx="2.200" ry="1.300" fill="var(--i2,var(--ik-rosa))"/><ellipse cx="19.500" cy="10.800" rx="2.200" ry="1.300" fill="var(--i2,var(--ik-rosa))"/><rect x="7" y="6.500" width="10" height="13.500" rx="4.500" fill="var(--i1,var(--ik-papir))"/><path d="M7.700 9.200h3.300v3.200H8.700a1.200 1.200 0 0 1-1-1.200z" fill="currentColor" stroke="none"/><ellipse cx="12" cy="16.500" rx="3.200" ry="2.300" fill="var(--i2,var(--ik-rosa))"/><path d="M10.900 16.500h.01M13.100 16.500h.01M14.500 10.500h.01" stroke-width="2.200"/>`,
    gris: `<path d="M6.500 8 5 4.500 9 6M17.500 8 19 4.500 15 6" fill="var(--i1,var(--ik-rosa))"/><circle cx="12" cy="12.500" r="7" fill="var(--i1,var(--ik-rosa))"/><ellipse cx="12" cy="14.500" rx="3" ry="2.300" fill="var(--i2,var(--ik-papir))"/><path d="M10.900 14.500h.01M13.100 14.500h.01M9 10.500h.01M15 10.500h.01" stroke-width="2.200"/>`,
    hoene: `<circle cx="11" cy="13" r="6.500" fill="var(--i1,var(--ik-papir))"/><path d="M8 7.200q.8-2.700 2.400-1.600.9-2 2.300-.2 1.800-.6 1.300 1.800" fill="var(--i2,var(--ik-rosa))"/><path d="M17 12l3.500 1.300-3.500 1.200z" fill="var(--ik-orange)"/><path d="M14 11h.01" stroke-width="2.200"/><path d="M7 14q2 2.500 4.500 1"/>`,
    faar: `<path d="M6 10a3 3 0 0 1 3.500-3 3 3 0 0 1 5 0 3 3 0 0 1 3.500 3 3 3 0 0 1 0 5.500 3 3 0 0 1-3.500 2.500h-5A3 3 0 0 1 6 15.500 3 3 0 0 1 6 10z" fill="var(--i1,var(--ik-papir))"/><ellipse cx="12" cy="14" rx="3.200" ry="3.800" fill="var(--i2,var(--ik-himmel))"/><path d="M10.700 13h.01M13.300 13h.01" stroke-width="2.200"/>`,
    bi: `<ellipse cx="8.500" cy="7.500" rx="2.500" ry="3.500" fill="var(--i2,var(--ik-himmel))"/><ellipse cx="15.500" cy="7.500" rx="2.500" ry="3.500" fill="var(--i2,var(--ik-himmel))"/><ellipse cx="12" cy="14.500" rx="5" ry="5.500" fill="var(--i1,var(--ik-smoer))"/><path d="M7.200 13.500h9.600M7.500 17h9"/>`,
    aeble: `<path d="M12 8c-1.500-1.300-6-1.500-6.500 3.500-.4 4.500 2.500 8.500 5 8.500.8 0 1-.4 1.500-.4s.7.4 1.500.4c2.500 0 5.400-4 5-8.500C18 6.500 13.500 6.700 12 8z" fill="var(--i1,var(--ik-mynte))"/><path d="M12 8c0-2 .5-3.500 1.800-4.500"/><path d="M12.500 6.200c1.500-1.800 3.500-1.600 4-1.500-.4 1.800-2 2.600-4 1.500z" fill="var(--i2,var(--ik-papir))"/>`,
    tomat: `<circle cx="12" cy="13.500" r="7" fill="var(--i1,var(--ik-rosa))"/><path d="M8.500 8.500 12 10l3.500-1.500-1.500-2.200-2 1.200-2-1.200z" fill="var(--i2,var(--ik-mynte))"/><path d="M12 10V6"/>`,
    citron: `<path d="M3.500 12.500c0-4 3.800-7 8.500-7s8.500 3 8.500 7-3.800 6.500-8.500 6.500-8.500-2.500-8.500-6.500z" fill="var(--i1,var(--ik-smoer))"/><path d="M20.500 12.500l1.300-1M3.500 12.500l-1.300-1"/><path d="M8.500 10q3.500-1.500 7 0"/>`,
    svamp: `<path d="M3.500 12a8.500 7.500 0 0 1 17 0z" fill="var(--i1,var(--ik-rosa))"/><path d="M9 12v5.500a3 3 0 0 0 6 0V12" fill="var(--i2,var(--ik-papir))"/><path d="M8.500 9.500h.01M13 8h.01M16 10.500h.01" stroke-width="2.600"/>`,
    ost: `<path d="M3.500 17.500V11L20.500 7v10.500a1 1 0 0 1-1 1h-15z" fill="var(--i1,var(--ik-smoer))"/><circle cx="9" cy="14.500" r="1.300" fill="var(--i2,var(--ik-papir))"/><circle cx="15" cy="12.500" r="1.500" fill="var(--i2,var(--ik-papir))"/><circle cx="16.500" cy="15.800" r="1" fill="var(--i2,var(--ik-papir))"/>`,
    honning: `<rect x="6" y="9" width="12" height="11" rx="3" fill="var(--i1,var(--ik-smoer))"/><rect x="7.500" y="5.500" width="9" height="3.500" rx="1" fill="var(--i2,var(--ik-papir))"/><rect x="8.500" y="12" width="7" height="5" rx="1.200" fill="var(--i2,var(--ik-papir))"/>`,
    kokkehue: `<path d="M7 19.500v-4.200a4 4 0 0 1-1-7.300 3.800 3.800 0 0 1 6-1.800 3.800 3.800 0 0 1 6 1.800 4 4 0 0 1-1 7.300v4.200z" fill="var(--i1,var(--ik-papir))"/><path d="M7 16.500h10M10 13v3M14 13v3"/>`,
    kagerulle: `<rect x="6" y="9" width="12" height="6" rx="3" fill="var(--i1,var(--ik-orange))"/><path d="M6 12H2.500M18 12h3.500" stroke-width="2.200"/><path d="M10 9.500v5M14 9.500v5"/>`,
    solsikke: `<g fill="var(--i1,var(--ik-smoer))"><circle cx="12" cy="5.500" r="2.300"/><circle cx="16.200" cy="7.300" r="2.300"/><circle cx="18" cy="11.500" r="2.300"/><circle cx="16.200" cy="15.700" r="2.300"/><circle cx="12" cy="17.500" r="2.300"/><circle cx="7.800" cy="15.700" r="2.300"/><circle cx="6" cy="11.500" r="2.300"/><circle cx="7.800" cy="7.300" r="2.300"/></g><circle cx="12" cy="11.500" r="3.200" fill="var(--i2,var(--ik-orange))"/><path d="M12 19.500v2"/>`,
    kande: `<path d="M7 7.500h9l-1 12.500a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z" fill="var(--i1,var(--ik-himmel))"/><path d="M16 10.500h1.800a2 2 0 0 1 0 4.500h-2.200"/><path d="M6 7.500h11M7.500 11.500h8"/>`,
    vindmoelle: `<path d="M9.500 21l1.500-9h2l1.500 9z" fill="var(--i1,var(--ik-rosa))"/><path d="M12 11 5.500 6.200 7 4.200zM12 11l6.500-4.800 1.500 2zM12 11l-6.500 4.800L4 13.800zM12 11l6.500 4.800-1.500 2z" fill="var(--i2,var(--ik-himmel))"/><circle cx="12" cy="11" r="1.200" fill="var(--i1,var(--ik-rosa))"/>`,
  };

  const svg = (navn, extra = '') => {
    const d = D[navn];
    if (!d) return '';
    return `<svg class="ikon ikon-${navn}${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  };

  const stjerner = (n, af = 5) => Array.from({ length: af }, (_, i) => svg(i < n ? 'stjerne' : 'stjerne0')).join('');
  // Runde knapper uden tekst: ikonet bærer betydningen, aria-label giver navnet. Synligt 44 px (tryk-mål), fylder én række i nettet.
  const rund = (navn, label, attr = '', kl = '') => `<button type="button" class="rund rund-s ${navn}${kl ? ' ' + kl : ''}" aria-label="${label}" title="${label}" ${attr}>${svg(navn)}</button>`;
  // Tilbage og Frem er én glaspille med ‹ og ›. Den vises altid; en halvdel, der ikke kan bruges (ingen side over, ingen side at gå frem til), er grå og uden link (aria-disabled).
  // href = null: der er ingen side over (forsiden). Frem får sit link af opdaterTf i app.js.
  const tilbage = (href, kl = '') => `<div class="tilbage tf${kl ? ' ' + kl : ''}" data-tpid="tilbage" role="group" aria-label="Tilbage og frem">`
    + (href ? `<a class="tf-del tf-tilbage" href="${href}" aria-label="Tilbage" title="Tilbage">${svg('tilbage')}</a>` : `<a class="tf-del tf-tilbage" role="link" aria-disabled="true" aria-label="Tilbage" title="Tilbage">${svg('tilbage')}</a>`)
    + `<a class="tf-del tf-frem" role="link" aria-disabled="true" aria-label="Frem" title="Frem">${svg('frem')}</a></div>`;
  // Profilikonerne (valg 32): id og navn. Navnet er det, en skærmlæser og teksten under ikonet siger. «gryde» bruges ikke mere (den er Opskrifter i bjælken), men gamle profiler har den, og den vises stadig.
  const PROFIL = [['gulerod', 'Gulerod'], ['kage', 'Kage'], ['broed', 'Brød'], ['croissant', 'Croissant'], ['aeg', 'Æg'], ['ko', 'Ko'], ['gris', 'Gris'], ['hoene', 'Høne'],
    ['faar', 'Får'], ['bi', 'Bi'], ['aeble', 'Æble'], ['tomat', 'Tomat'], ['citron', 'Citron'], ['svamp', 'Svamp'], ['ost', 'Ost'], ['honning', 'Honning'],
    ['kokkehue', 'Kokkehue'], ['kagerulle', 'Kagerulle'], ['solsikke', 'Solsikke'], ['kande', 'Mælkekande'], ['vindmoelle', 'Vindmølle']];
  const profilNavn = id => (PROFIL.find(p => p[0] === id) || [])[1] || (id === 'gryde' ? 'Gryde' : '');
  return { svg, stjerner, rund, tilbage, navne: Object.keys(D), PROFIL, profilNavn };
})();

// Ikoner i den faste HTML (fx tandhjulet foroven): <a data-ikon="tandhjul">
document.querySelectorAll('[data-ikon]').forEach(e => { e.innerHTML = Ikoner.svg(e.dataset.ikon); });
