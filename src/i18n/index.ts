// ===================================================
// FUSION MUSHROOM BARS EU - LOCALIZATION ARCHITECTURE
// Multilingual European Dictionaries & Resolvers
// ===================================================

import { LocaleCode } from '@/types';

export const SUPPORTED_LOCALES: LocaleCode[] = ['en', 'de', 'fr', 'es', 'it', 'nl'];
export const DEFAULT_LOCALE: LocaleCode = 'en';

export interface Dictionary {
  common: {
    brandName: string;
    tagline: string;
    supportEmail: string;
    discreetPackagingNotice: string;
  };
  navigation: {
    shop: string;
    wholesale: string;
    labReports: string;
    origins: string;
    about: string;
    faq: string;
    howToPayCrypto: string;
    cart: string;
    account: string;
  };
  wholesale: {
    navLabel: string;
    badge: string;
    announcement: string;
    shopBannerTitle: string;
    shopBannerCta: string;
    filterToggle: string;
    fromLabel: string;
    tierTableTitle: string;
    addMoreNudge: string;
    maxTierUnlocked: string;
    bulkSavingsLabel: string;
    requestQuoteLink: string;
    cartNudge: string;
  };
  bottomBar: {
    home: string;
    shop: string;
    search: string;
    cart: string;
    account: string;
  };
  commerce: {
    addToCart: string;
    outOfStock: string;
    subtotal: string;
    shipping: string;
    freeShippingQualified: string;
    freeShippingRemaining: string;
    total: string;
    checkout: string;
    discreetPackaging: string;
    orderNumber: string;
    status: string;
  };
  shipping: {
    standardName: string;
    standardEst: string;
    expressName: string;
    expressEst: string;
    discreetGuarantee: string;
  };
  payment: {
    bankTransfer: string;
    cryptoTransfer: string;
    sepaInstructions: string;
    cryptoInstructions: string;
    submitProof: string;
    proofPlaceholder: string;
    cryptoDiscountBadge: string;
    cryptoDiscountTitle: string;
    cryptoDiscountBody: string;
    cryptoDiscountLine: string;
    cryptoDiscountPrice: string;
    howToPayLink: string;
  };
}

export const DICTIONARIES: Record<LocaleCode, Dictionary> = {
  en: {
    common: {
      brandName: 'Fusion Mushroom Bars EU',
      tagline: 'Gourmet Artisan Chocolate & Certified Botanical Mycology',
      supportEmail: 'sales@fusionbars.eu',
      discreetPackagingNotice: 'Discreet European Dispatch from NL, ES, DE, FR',
    },
    navigation: {
      shop: 'Shop Collection',
      wholesale: 'Wholesale',
      labReports: 'Lab Reports (COA)',
      origins: 'Fulfilment Hubs',
      about: 'About',
      faq: 'FAQs',
      howToPayCrypto: 'How to Pay with Crypto',
      cart: 'Shopping Bag',
      account: 'Customer Account',
    },
    wholesale: {
      navLabel: 'Wholesale',
      badge: 'Bulk discounts',
      announcement: 'Bulk orders? Save up to {percent}%',
      shopBannerTitle: 'Buying in bulk? Save up to {percent}% on 10+ units',
      shopBannerCta: 'See wholesale pricing',
      filterToggle: 'Wholesale / Bulk',
      fromLabel: 'From',
      tierTableTitle: 'Wholesale Quantity Tiers',
      addMoreNudge: 'Add {count} more to save {percent}%',
      maxTierUnlocked: 'Maximum bulk tier ({percent}% off) unlocked',
      bulkSavingsLabel: 'Wholesale savings',
      requestQuoteLink: 'Request custom quote for 500+ units',
      cartNudge: 'Add {count} more unit(s) of {product} to unlock {percent}% bulk savings',
    },
    bottomBar: {
      home: 'Home',
      shop: 'Shop',
      search: 'Search',
      cart: 'Bag',
      account: 'Account',
    },
    commerce: {
      addToCart: 'Add to Bag',
      outOfStock: 'Out of Stock',
      subtotal: 'Subtotal',
      shipping: 'Shipping',
      freeShippingQualified: 'You qualify for Free Standard Shipping!',
      freeShippingRemaining: 'Add {amount} more for Free European Shipping',
      total: 'Grand Total',
      checkout: 'Proceed to Checkout',
      discreetPackaging: '100% Odorless, Plain Discreet Packaging',
      orderNumber: 'Order Number',
      status: 'Status',
    },
    shipping: {
      standardName: 'Standard Discreet Courier',
      standardEst: '2-4 business days across Europe',
      expressName: 'Express Priority Courier',
      expressEst: '1-2 business days express dispatch',
      discreetGuarantee: 'Plain unmarked parcel with generic European sender details',
    },
    payment: {
      bankTransfer: 'Bank Transfer (SEPA / IBAN)',
      cryptoTransfer: 'Cryptocurrency',
      sepaInstructions: 'Please send funds using your unique Order Reference in the transfer memo.',
      cryptoInstructions: 'Send the exact amount to the designated wallet and enter your transaction hash.',
      submitProof: 'Confirm Payment Transfer',
      proofPlaceholder: 'Enter SEPA Reference or Crypto Transaction Hash (TXID)',
      cryptoDiscountBadge: 'Save 10%',
      cryptoDiscountTitle: 'Pay with cryptocurrency and save 10%',
      cryptoDiscountBody: 'Bitcoin, Ethereum, and Bitcoin Cash take 10% off the merchandise subtotal. Shipping stays the same.',
      cryptoDiscountLine: 'Cryptocurrency discount (10%)',
      cryptoDiscountPrice: 'With cryptocurrency',
      howToPayLink: 'New to crypto? Read our step-by-step guide →',
    },
  },
  de: {
    common: {
      brandName: 'Fusion Mushroom Bars EU',
      tagline: 'Feinste handwerkliche Schokolade & zertifizierte Botanik',
      supportEmail: 'sales@fusionbars.eu',
      discreetPackagingNotice: 'Diskreter europaweiter Versand aus NL, ES, DE, FR',
    },
    navigation: {
      shop: 'Kollektion',
      wholesale: 'Großhandel',
      labReports: 'Laborberichte',
      origins: 'Versandzentren',
      about: 'Über Fusion EU',
      faq: 'FAQ',
      howToPayCrypto: 'Mit Krypto bezahlen',
      cart: 'Warenkorb',
      account: 'Kundenkonto',
    },
    wholesale: {
      navLabel: 'Großhandel',
      badge: 'Mengenrabatt',
      announcement: 'Großbestellungen? Bis zu {percent}% sparen',
      shopBannerTitle: 'In großen Mengen kaufen? Bis zu {percent}% Rabatt ab 10 Stück',
      shopBannerCta: 'Großhandelspreise ansehen',
      filterToggle: 'Großhandel / Mengenrabatt',
      fromLabel: 'Ab',
      tierTableTitle: 'Mengenrabatt-Staffel',
      addMoreNudge: 'Noch {count} hinzufügen für {percent}% Rabatt',
      maxTierUnlocked: 'Höchste Staffel ({percent}% Rabatt) aktiv',
      bulkSavingsLabel: 'Mengenrabatt',
      requestQuoteLink: 'Individuelles Angebot für 500+ Stück anfragen',
      cartNudge: 'Noch {count} Stück von {product} hinzufügen für {percent}% Mengenrabatt',
    },
    bottomBar: {
      home: 'Start',
      shop: 'Shop',
      search: 'Suche',
      cart: 'Korb',
      account: 'Konto',
    },
    commerce: {
      addToCart: 'In den Warenkorb',
      outOfStock: 'Nicht vorrätig',
      subtotal: 'Zwischensumme',
      shipping: 'Versand',
      freeShippingQualified: 'Kostenloser Standardversand freigeschaltet!',
      freeShippingRemaining: 'Noch {amount} bis zum kostenlosen Versand',
      total: 'Gesamtbetrag',
      checkout: 'Zur Kasse',
      discreetPackaging: '100% geruchsneutral, neutrale Verpackung',
      orderNumber: 'Bestellnummer',
      status: 'Status',
    },
    shipping: {
      standardName: 'Standard Diskreter Versand',
      standardEst: '2-4 Werktage in ganz Europa',
      expressName: 'Express Priority Kurier',
      expressEst: '1-2 Werktage Expressversand',
      discreetGuarantee: 'Neutrales Paket ohne jegliche Markenhinweise',
    },
    payment: {
      bankTransfer: 'Banküberweisung (SEPA / IBAN)',
      cryptoTransfer: 'Kryptowährung',
      sepaInstructions: 'Bitte geben Sie bei der Überweisung Ihre Bestellnummer als Verwendungszweck an.',
      cryptoInstructions: 'Senden Sie den Betrag an die angegebene Adresse und tragen Sie den TXID-Hash ein.',
      cryptoDiscountBadge: '10% sparen',
      cryptoDiscountTitle: 'Mit Kryptowährung zahlen und 10% sparen',
      cryptoDiscountBody: 'Bitcoin, Ethereum und Bitcoin Cash reduzieren die Warensumme um 10%. Die Versandkosten bleiben gleich.',
      cryptoDiscountLine: 'Kryptowährungsrabatt (10%)',
      cryptoDiscountPrice: 'Mit Kryptowährung',
      submitProof: 'Zahlung bestätigen',
      proofPlaceholder: 'SEPA-Referenz oder Transaktions-Hash (TXID) eingeben',
      howToPayLink: 'Neu bei Krypto? Zur Schritt-für-Schritt-Anleitung →',
    },
  },
  fr: {
    common: {
      brandName: 'Fusion Mushroom Bars EU',
      tagline: 'Chocolat artisanal gourmet & mycologie botanique certifiée',
      supportEmail: 'sales@fusionbars.eu',
      discreetPackagingNotice: 'Expédition européenne discrète depuis NL, ES, DE, FR',
    },
    navigation: {
      shop: 'Collection',
      wholesale: 'Vente en gros',
      labReports: 'Analyses Labo',
      origins: 'Centres Logistiques',
      about: 'À propos',
      faq: 'FAQ',
      howToPayCrypto: 'Payer en crypto',
      cart: 'Panier',
      account: 'Mon Compte',
    },
    wholesale: {
      navLabel: 'Grossiste',
      badge: 'Tarifs dégressifs',
      announcement: 'Commandes en gros ? Économisez jusqu’à {percent}%',
      shopBannerTitle: 'Achat en volume ? Économisez jusqu’à {percent}% dès 10 unités',
      shopBannerCta: 'Voir les tarifs grossiste',
      filterToggle: 'Grossiste / Volume',
      fromLabel: 'Dès',
      tierTableTitle: 'Paliers de remise volume',
      addMoreNudge: 'Ajoutez {count} de plus pour économiser {percent}%',
      maxTierUnlocked: 'Palier maximal ({percent}% de remise) débloqué',
      bulkSavingsLabel: 'Remise volume',
      requestQuoteLink: 'Demander un devis pour 500+ unités',
      cartNudge: 'Ajoutez {count} unité(s) de {product} pour économiser {percent}%',
    },
    bottomBar: {
      home: 'Accueil',
      shop: 'Boutique',
      search: 'Recherche',
      cart: 'Panier',
      account: 'Compte',
    },
    commerce: {
      addToCart: 'Ajouter au panier',
      outOfStock: 'Rupture de stock',
      subtotal: 'Sous-total',
      shipping: 'Livraison',
      freeShippingQualified: 'Livraison standard gratuite accordée !',
      freeShippingRemaining: 'Ajoutez {amount} pour la livraison gratuite',
      total: 'Total TTC',
      checkout: 'Commander',
      discreetPackaging: 'Colis 100% discret et sans odeur',
      orderNumber: 'Numéro de commande',
      status: 'Statut',
    },
    shipping: {
      standardName: 'Courrier Standard Discret',
      standardEst: '2-4 jours ouvrés en Europe',
      expressName: 'Courrier Express Prioritaire',
      expressEst: '1-2 jours ouvrés',
      discreetGuarantee: 'Emballage neutre sans aucune mention extérieure',
    },
    payment: {
      bankTransfer: 'Virement bancaire (SEPA / IBAN)',
      cryptoTransfer: 'Cryptomonnaie',
      sepaInstructions: 'Veuillez indiquer votre référence de commande en libellé de virement.',
      cryptoInstructions: 'Envoyez le montant à l’adresse indiquée puis confirmez le hash de transaction.',
      cryptoDiscountBadge: '−10 %',
      cryptoDiscountTitle: 'Payez en cryptomonnaie et économisez 10 %',
      cryptoDiscountBody: 'Bitcoin, Ethereum et Bitcoin Cash réduisent le sous-total des articles de 10 %. Les frais de livraison ne changent pas.',
      cryptoDiscountLine: 'Remise cryptomonnaie (10 %)',
      cryptoDiscountPrice: 'En cryptomonnaie',
      submitProof: 'Confirmer le virement',
      proofPlaceholder: 'Référence de virement ou hash de transaction (TXID)',
      howToPayLink: 'Nouveau en crypto ? Voir notre guide étape par étape →',
    },
  },
  es: {
    common: {
      brandName: 'Fusion Mushroom Bars EU',
      tagline: 'Chocolate artesanal gourmet y micología botánica certificada',
      supportEmail: 'sales@fusionbars.eu',
      discreetPackagingNotice: 'Envío discreto desde centros en NL, ES, DE, FR',
    },
    navigation: {
      shop: 'Colección',
      wholesale: 'Mayorista',
      labReports: 'Certificados COA',
      origins: 'Centros de Envío',
      about: 'Sobre Nosotros',
      faq: 'FAQ',
      howToPayCrypto: 'Cómo pagar con cripto',
      cart: 'Cesta',
      account: 'Mi Cuenta',
    },
    wholesale: {
      navLabel: 'Mayorista',
      badge: 'Descuento por volumen',
      announcement: '¿Pedidos al por mayor? Ahorra hasta un {percent}%',
      shopBannerTitle: '¿Compra al por mayor? Ahorra hasta un {percent}% desde 10 unidades',
      shopBannerCta: 'Ver precios mayoristas',
      filterToggle: 'Mayorista / Volumen',
      fromLabel: 'Desde',
      tierTableTitle: 'Descuentos por cantidad',
      addMoreNudge: 'Añade {count} más para ahorrar un {percent}%',
      maxTierUnlocked: 'Nivel máximo ({percent}% dto.) desbloqueado',
      bulkSavingsLabel: 'Ahorro mayorista',
      requestQuoteLink: 'Solicitar presupuesto para 500+ unidades',
      cartNudge: 'Añade {count} unidad(es) de {product} para ahorrar un {percent}%',
    },
    bottomBar: {
      home: 'Inicio',
      shop: 'Tienda',
      search: 'Buscar',
      cart: 'Cesta',
      account: 'Cuenta',
    },
    commerce: {
      addToCart: 'Añadir a la cesta',
      outOfStock: 'Agotado',
      subtotal: 'Subtotal',
      shipping: 'Envío',
      freeShippingQualified: '¡Envío estándar gratuito aplicado!',
      freeShippingRemaining: 'Añade {amount} más para envío gratuito',
      total: 'Total',
      checkout: 'Tramitar Pedido',
      discreetPackaging: 'Paquete 100% discreto y sin olores',
      orderNumber: 'Número de pedido',
      status: 'Estado',
    },
    shipping: {
      standardName: 'Mensajería Estándar Discreta',
      standardEst: '2-4 días hábiles',
      expressName: 'Mensajería Express Prioritaria',
      expressEst: '1-2 días hábiles',
      discreetGuarantee: 'Empaque neutro sin distintivos comerciales',
    },
    payment: {
      bankTransfer: 'Transferencia bancaria (SEPA / IBAN)',
      cryptoTransfer: 'Criptomoneda',
      sepaInstructions: 'Indique su referencia de pedido en el concepto de la transferencia.',
      cryptoInstructions: 'Transfiera a la dirección y pegue el hash de transacción (TXID).',
      cryptoDiscountBadge: 'Ahorra 10%',
      cryptoDiscountTitle: 'Paga con criptomoneda y ahorra un 10%',
      cryptoDiscountBody: 'Bitcoin, Ethereum y Bitcoin Cash descuentan un 10% del subtotal de los productos. El envío no cambia.',
      cryptoDiscountLine: 'Descuento por criptomoneda (10%)',
      cryptoDiscountPrice: 'Con criptomoneda',
      submitProof: 'Confirmar Pago',
      proofPlaceholder: 'Referencia bancaria o hash TXID',
      howToPayLink: '¿Nuevo en cripto? Lee nuestra guía paso a paso →',
    },
  },
  it: {
    common: {
      brandName: 'Fusion Mushroom Bars EU',
      tagline: 'Cioccolato artigianale gourmet e micologia botanica certificata',
      supportEmail: 'sales@fusionbars.eu',
      discreetPackagingNotice: 'Spedizione discreta dai centri NL, ES, DE, FR',
    },
    navigation: {
      shop: 'Collezione',
      wholesale: 'Ingrosso',
      labReports: 'Certificati Analisi',
      origins: 'Centri Logistici',
      about: 'Chi Siamo',
      faq: 'FAQ',
      howToPayCrypto: 'Come pagare in crypto',
      cart: 'Carrello',
      account: 'Il Mio Account',
    },
    wholesale: {
      navLabel: 'Ingrosso',
      badge: 'Sconti quantità',
      announcement: 'Ordini all’ingrosso? Risparmia fino al {percent}%',
      shopBannerTitle: 'Acquisti all’ingrosso? Risparmia fino al {percent}% da 10 unità',
      shopBannerCta: 'Vedi listino ingrosso',
      filterToggle: 'Ingrosso / Quantità',
      fromLabel: 'Da',
      tierTableTitle: 'Scaglioni di sconto quantità',
      addMoreNudge: 'Aggiungi {count} in più per risparmiare il {percent}%',
      maxTierUnlocked: 'Sconto massimo ({percent}%) sbloccato',
      bulkSavingsLabel: 'Risparmio ingrosso',
      requestQuoteLink: 'Richiedi preventivo per 500+ unità',
      cartNudge: 'Aggiungi {count} unità di {product} per sbloccare il {percent}% di sconto',
    },
    bottomBar: {
      home: 'Home',
      shop: 'Shop',
      search: 'Cerca',
      cart: 'Carrello',
      account: 'Account',
    },
    commerce: {
      addToCart: 'Aggiungi al carrello',
      outOfStock: 'Esaurito',
      subtotal: 'Subtotale',
      shipping: 'Spedizione',
      freeShippingQualified: 'Spedizione standard gratuita qualificata!',
      freeShippingRemaining: 'Aggiungi altri {amount} per la spedizione gratuita',
      total: 'Totale',
      checkout: 'Procedi all’ordine',
      discreetPackaging: 'Pacco 100% discreto e inodore',
      orderNumber: 'Numero d’ordine',
      status: 'Stato',
    },
    shipping: {
      standardName: 'Corriere Standard Discreto',
      standardEst: '2-4 giorni lavorativi',
      expressName: 'Corriere Espresso Prioritario',
      expressEst: '1-2 giorni lavorativi',
      discreetGuarantee: 'Scatola anonima senza loghi esterni',
    },
    payment: {
      bankTransfer: 'Bonifico Bancario (SEPA / IBAN)',
      cryptoTransfer: 'Criptovaluta',
      sepaInstructions: 'Inserire il riferimento d’ordine nella causale del bonifico.',
      cryptoInstructions: 'Invia l’importo esatto e inserisci l’hash della transazione.',
      cryptoDiscountBadge: 'Risparmia 10%',
      cryptoDiscountTitle: 'Paga in criptovaluta e risparmia il 10%',
      cryptoDiscountBody: 'Bitcoin, Ethereum e Bitcoin Cash riducono il subtotale della merce del 10%. La spedizione resta invariata.',
      cryptoDiscountLine: 'Sconto criptovaluta (10%)',
      cryptoDiscountPrice: 'Con criptovaluta',
      submitProof: 'Conferma Pagamento',
      proofPlaceholder: 'Riferimento bonifico o hash TXID',
      howToPayLink: 'Nuovo alle crypto? Leggi la guida passo dopo passo →',
    },
  },
  nl: {
    common: {
      brandName: 'Fusion Mushroom Bars EU',
      tagline: 'Ambachtelijke chocolade & gecertificeerde botanische mycologie',
      supportEmail: 'sales@fusionbars.eu',
      discreetPackagingNotice: 'Discrete Europese verzending vanuit NL, ES, DE, FR',
    },
    navigation: {
      shop: 'Collectie',
      wholesale: 'Groothandel',
      labReports: 'Labrapporten',
      origins: 'Verzendhubs',
      about: 'Over Fusion EU',
      faq: 'FAQ',
      howToPayCrypto: 'Betalen met crypto',
      cart: 'Winkelmand',
      account: 'Mijn Account',
    },
    wholesale: {
      navLabel: 'Groothandel',
      badge: 'Staffelkorting',
      announcement: 'Groothandel? Bespaar tot {percent}%',
      shopBannerTitle: 'Groot inkopen? Bespaar tot {percent}% vanaf 10 stuks',
      shopBannerCta: 'Bekijk groothandelsprijzen',
      filterToggle: 'Groothandel / Bulk',
      fromLabel: 'Vanaf',
      tierTableTitle: 'Staffelkorting per aantal',
      addMoreNudge: 'Voeg er {count} toe voor {percent}% korting',
      maxTierUnlocked: 'Hoogste staffel ({percent}% korting) bereikt',
      bulkSavingsLabel: 'Groothandelskorting',
      requestQuoteLink: 'Offerte aanvragen voor 500+ stuks',
      cartNudge: 'Voeg {count} stuks van {product} toe voor {percent}% staffelkorting',
    },
    bottomBar: {
      home: 'Home',
      shop: 'Shop',
      search: 'Zoeken',
      cart: 'Tas',
      account: 'Account',
    },
    commerce: {
      addToCart: 'In winkelmand',
      outOfStock: 'Uitverkocht',
      subtotal: 'Subtotaal',
      shipping: 'Verzending',
      freeShippingQualified: 'Gratis standaard verzending geactiveerd!',
      freeShippingRemaining: 'Voeg nog {amount} toe voor gratis verzending',
      total: 'Totaalbedrag',
      checkout: 'Afrekenen',
      discreetPackaging: '100% geurneutraal, discrete verpakking',
      orderNumber: 'Bestelnummer',
      status: 'Status',
    },
    shipping: {
      standardName: 'Standaard Discrete Koerier',
      standardEst: '2-4 werkdagen binnen Europa',
      expressName: 'Express Prioriteit Koerier',
      expressEst: '1-2 werkdagen',
      discreetGuarantee: 'Neutrale verpakking zonder opdruk of logo',
    },
    payment: {
      bankTransfer: 'Bankoverschrijving (SEPA / IBAN)',
      cryptoTransfer: 'Cryptocurrency',
      sepaInstructions: 'Vermeld uw unieke bestelreferentie in de betalingsomschrijving.',
      cryptoInstructions: 'Maak het exacte bedrag over en voer uw transactiehash (TXID) in.',
      cryptoDiscountBadge: 'Bespaar 10%',
      cryptoDiscountTitle: 'Betaal met cryptocurrency en bespaar 10%',
      cryptoDiscountBody: 'Bitcoin, Ethereum en Bitcoin Cash geven 10% korting op het productsubtotaal. Verzendkosten blijven gelijk.',
      cryptoDiscountLine: 'Cryptokorting (10%)',
      cryptoDiscountPrice: 'Met cryptocurrency',
      submitProof: 'Betaling Bevestigen',
      proofPlaceholder: 'SEPA-referentie of crypto TXID',
      howToPayLink: 'Nieuw met crypto? Lees onze stapsgewijze handleiding →',
    },
  },
};

export function getDictionary(locale: LocaleCode = DEFAULT_LOCALE): Dictionary {
  return DICTIONARIES[locale] || DICTIONARIES.en;
}
