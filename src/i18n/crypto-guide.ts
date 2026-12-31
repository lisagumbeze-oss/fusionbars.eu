import { LocaleCode } from '@/types';
import { DEFAULT_LOCALE } from './index';

export type CryptoProviderKey = 'moonpay' | 'bitcoincom' | 'coinbase';

export interface CryptoProviderGuide {
  id: CryptoProviderKey;
  optionLabel: string;
  name: string;
  tagline: string;
  url: string;
  urlLabel: string;
  bestFor: string;
  steps: string[];
}

export interface CryptoGuideDictionary {
  metaTitle: string;
  metaDescription: string;
  breadcrumbHome: string;
  breadcrumbCurrent: string;
  heroBadge: string;
  heroTitle: string;
  heroIntroBeforeBrand: string;
  heroIntroAfterBrandBeforeDiscount: string;
  heroIntroDiscountHighlight: string;
  heroIntroAfterDiscount: string;
  heroShopCta: string;
  heroSupportCta: string;
  providersEyebrow: string;
  providerViewingLabel: string;
  providerViewGuideLabel: string;
  stepByStepSuffix: string;
  howToPayWithPrefix: string;
  importantEyebrow: string;
  importantTitle: string;
  importantBodyBeforeStatus: string;
  importantStatusWord: string;
  importantBodyAfterStatusBeforeRef: string;
  importantBodyAfterRef: string;
  whatsappCta: string;
  emailCta: string;
  whatsappPrefill: string;
  emailSubject: string;
  trustItems: [string, string, string];
  providers: CryptoProviderGuide[];
}

const CRYPTO_GUIDE_DICTIONARIES: Record<LocaleCode, CryptoGuideDictionary> = {
  en: {
    metaTitle: 'How to Buy & Pay with Crypto (Save {percent}%) | Fusion Mushroom Bars EU',
    metaDescription:
      'Step-by-step guide to paying with Bitcoin (BTC), Ethereum (ETH), or Bitcoin Cash (BCH) on Fusion Mushroom Bars EU using MoonPay, buy.bitcoin.com, or Coinbase and saving {percent}% automatically.',
    breadcrumbHome: 'Home',
    breadcrumbCurrent: 'How to Pay with Crypto',
    heroBadge: 'Automatic {percent}% OFF · No Coupon Code Needed',
    heroTitle: 'How to Buy & Pay with Crypto (Save {percent}%)',
    heroIntroBeforeBrand: 'Paying with Cryptocurrency (BTC / ETH / BCH) on',
    heroIntroAfterBrandBeforeDiscount: 'automatically deducts',
    heroIntroDiscountHighlight: '{percent}% off your merchandise subtotal',
    heroIntroAfterDiscount:
      'at checkout (EUR). Don’t have crypto yet? Follow one of our 3 easy payment options below.',
    heroShopCta: 'Shop & Save {percent}%',
    heroSupportCta: 'Need Help? Chat on WhatsApp',
    providersEyebrow: 'Payment Instructions — Choose Your Provider',
    providerViewingLabel: 'Viewing Instructions',
    providerViewGuideLabel: 'View Step-by-Step Guide →',
    stepByStepSuffix: 'Step-by-Step',
    howToPayWithPrefix: 'How to Pay with',
    importantEyebrow: 'Important Final Step',
    importantTitle: 'Send Your Screenshot Once “Completed”',
    importantBodyBeforeStatus:
      'After payment is made, submit your transaction hash (TXID) on the order screen and send us a screenshot once the status shows',
    importantStatusWord: '“Completed”',
    importantBodyAfterStatusBeforeRef: 'along with your order reference (',
    importantBodyAfterRef: ') via WhatsApp or email for immediate European hub dispatch.',
    whatsappCta: 'Send via WhatsApp',
    emailCta: 'Email Screenshot',
    whatsappPrefill:
      'Hi Fusion Mushroom Bars EU, I am ready to send my completed crypto payment screenshot for my order on fusionbars.eu.',
    emailSubject: 'Crypto Payment Screenshot — Fusion Mushroom Bars EU',
    trustItems: [
      'Automatic {percent}% OFF Crypto Orders',
      'BTC · ETH · BCH Accepted',
      'Discreet EU Dispatch & Email Updates',
    ],
    providers: [
      {
        id: 'moonpay',
        optionLabel: 'Option #1',
        name: 'MoonPay',
        tagline: 'Fast card, Apple Pay & SEPA bank-to-crypto checkout in minutes.',
        url: 'https://www.moonpay.com/buy',
        urlLabel: 'Open MoonPay.com',
        bestFor: 'Fastest for first-time buyers',
        steps: [
          'Place your order on fusionbars.eu/checkout and select Cryptocurrency to automatically receive {percent}% OFF your merchandise subtotal.',
          'Copy the exact EUR/crypto order total and the Fusion Mushroom Bars EU wallet address shown on your order confirmation screen or email.',
          'Visit MoonPay.com, select Bitcoin (BTC), Ethereum (ETH), or Bitcoin Cash (BCH), and enter your discounted order total in EUR.',
          'Paste our Fusion Mushroom Bars EU wallet address as the destination wallet (double-check every character).',
          'Complete quick verification and pay with your debit/credit card, Apple Pay, or SEPA bank transfer.',
          'Once MoonPay shows the status as “Completed”, take a screenshot and send it to us with your order reference (FB-EU-...).',
        ],
      },
      {
        id: 'bitcoincom',
        optionLabel: 'Option #2',
        name: 'buy.bitcoin.com',
        tagline: 'Simple direct Bitcoin & crypto purchases sent straight to our wallet.',
        url: 'https://buy.bitcoin.com/',
        urlLabel: 'Open buy.bitcoin.com',
        bestFor: 'Direct BTC / BCH transfers',
        steps: [
          'Complete checkout on fusionbars.eu selecting Cryptocurrency ({percent}% discount applied automatically).',
          'Get your unique order reference (FB-EU-...) and our receiving wallet address from your confirmation screen or email.',
          'Go to buy.bitcoin.com, choose your cryptocurrency (BTC, ETH, or BCH), and enter your discounted EUR order total.',
          'Enter our Fusion Mushroom Bars EU wallet address as the receiving address.',
          'Follow the on-screen payment prompts to confirm your purchase.',
          'When the transaction status shows “Completed”, send us a screenshot along with your order number.',
        ],
      },
      {
        id: 'coinbase',
        optionLabel: 'Option #3',
        name: 'Coinbase.com',
        tagline: 'Trusted European exchange for instant crypto purchases and wallet transfers.',
        url: 'https://www.coinbase.com/',
        urlLabel: 'Open Coinbase.com',
        bestFor: 'Existing crypto wallet users',
        steps: [
          'Place your order on fusionbars.eu/checkout and select Cryptocurrency to lock in your automatic {percent}% OFF.',
          'Sign in to your Coinbase account (or create one) and purchase BTC, ETH, or BCH for your discounted EUR order amount.',
          'Select “Send & Receive” → “Send” in Coinbase.',
          'Paste the exact Fusion Mushroom Bars EU wallet address shown for your order and confirm the exact crypto send amount.',
          'Review the network fee and click “Send Now” to broadcast the transaction.',
          'Take a screenshot once the transfer is marked “Completed” and share it with us via WhatsApp or email.',
        ],
      },
    ],
  },
  de: {
    metaTitle: 'Mit Krypto kaufen & bezahlen ({percent}% sparen) | Fusion Mushroom Bars EU',
    metaDescription:
      'Schritt-für-Schritt-Anleitung zur Zahlung mit Bitcoin (BTC), Ethereum (ETH) oder Bitcoin Cash (BCH) bei Fusion Mushroom Bars EU über MoonPay, buy.bitcoin.com oder Coinbase mit {percent}% Rabatt.',
    breadcrumbHome: 'Start',
    breadcrumbCurrent: 'Mit Krypto bezahlen',
    heroBadge: 'Automatisch {percent}% Rabatt · Kein Gutscheincode nötig',
    heroTitle: 'So kaufen & bezahlen Sie mit Krypto ({percent}% sparen)',
    heroIntroBeforeBrand: 'Bei Zahlung mit Kryptowährung (BTC / ETH / BCH) auf',
    heroIntroAfterBrandBeforeDiscount: 'werden an der Kasse automatisch',
    heroIntroDiscountHighlight: '{percent}% von Ihrer Warenzwischensumme',
    heroIntroAfterDiscount:
      'abgezogen (EUR). Noch keine Kryptowährung? Nutzen Sie einfach eine unserer 3 schnellen Optionen unten.',
    heroShopCta: 'Shoppen & {percent}% sparen',
    heroSupportCta: 'Hilfe nötig? WhatsApp-Chat',
    providersEyebrow: 'Zahlungsanleitung — Wählen Sie Ihren Anbieter',
    providerViewingLabel: 'Anleitung aktiv',
    providerViewGuideLabel: 'Schritt-für-Schritt-Anleitung →',
    stepByStepSuffix: 'Schritt für Schritt',
    howToPayWithPrefix: 'So zahlen Sie mit',
    importantEyebrow: 'Wichtiger letzter Schritt',
    importantTitle: 'Screenshot senden, sobald „Abgeschlossen“ angezeigt wird',
    importantBodyBeforeStatus:
      'Tragen Sie nach der Zahlung Ihren Transaktions-Hash (TXID) auf der Bestellseite ein und senden Sie uns einen Screenshot, sobald der Status',
    importantStatusWord: '„Abgeschlossen“',
    importantBodyAfterStatusBeforeRef: 'anzeigt, zusammen mit Ihrer Bestellnummer (',
    importantBodyAfterRef: ') per WhatsApp oder E-Mail für den sofortigen Versand aus unserem EU-Hub.',
    whatsappCta: 'Per WhatsApp senden',
    emailCta: 'Per E-Mail senden',
    whatsappPrefill:
      'Hallo Fusion Mushroom Bars EU, ich möchte den Screenshot meiner abgeschlossenen Krypto-Zahlung für meine Bestellung auf fusionbars.eu senden.',
    emailSubject: 'Krypto-Zahlungsnachweis — Fusion Mushroom Bars EU',
    trustItems: [
      'Automatisch {percent}% Rabatt bei Krypto',
      'BTC · ETH · BCH akzeptiert',
      'Diskreter EU-Versand & E-Mail-Updates',
    ],
    providers: [
      {
        id: 'moonpay',
        optionLabel: 'Option #1',
        name: 'MoonPay',
        tagline: 'Schneller Krypto-Kauf per Karte, Apple Pay & SEPA-Überweisung in wenigen Minuten.',
        url: 'https://www.moonpay.com/buy',
        urlLabel: 'MoonPay.com öffnen',
        bestFor: 'Am schnellsten für Einsteiger',
        steps: [
          'Geben Sie Ihre Bestellung auf fusionbars.eu/checkout auf und wählen Sie Kryptowährung, um automatisch {percent}% Rabatt auf den Warenwert zu erhalten.',
          'Kopieren Sie den exakten EUR-/Krypto-Gesamtbetrag und die Wallet-Adresse von Fusion Mushroom Bars EU aus Ihrer Bestellbestätigung.',
          'Öffnen Sie MoonPay.com, wählen Sie Bitcoin (BTC), Ethereum (ETH) oder Bitcoin Cash (BCH) und geben Sie den rabattierten Bestellbetrag in EUR ein.',
          'Fügen Sie unsere Wallet-Adresse von Fusion Mushroom Bars EU als Zieladresse ein (prüfen Sie jedes Zeichen sorgfältig).',
          'Schließen Sie die kurze Verifizierung ab und zahlen Sie per Debit-/Kreditkarte, Apple Pay oder SEPA-Überweisung.',
          'Sobald MoonPay den Status „Abgeschlossen“ (Completed) anzeigt, machen Sie einen Screenshot und senden ihn uns mit Ihrer Bestellnummer (FB-EU-...).',
        ],
      },
      {
        id: 'bitcoincom',
        optionLabel: 'Option #2',
        name: 'buy.bitcoin.com',
        tagline: 'Einfacher Direktkauf von Bitcoin & Krypto direkt an unsere Wallet-Adresse.',
        url: 'https://buy.bitcoin.com/',
        urlLabel: 'buy.bitcoin.com öffnen',
        bestFor: 'Direkte BTC- / BCH-Transfers',
        steps: [
          'Schließen Sie den Checkout auf fusionbars.eu mit der Zahlungsart Kryptowährung ab ({percent}% Rabatt wird automatisch angewendet).',
          'Notieren Sie Ihre Bestellnummer (FB-EU-...) und unsere Empfangs-Wallet-Adresse aus der Bestellbestätigung oder E-Mail.',
          'Besuchen Sie buy.bitcoin.com, wählen Sie Ihre Kryptowährung (BTC, ETH oder BCH) und geben Sie Ihren rabattierten EUR-Betrag ein.',
          'Tragen Sie unsere Wallet-Adresse von Fusion Mushroom Bars EU als Empfangsadresse ein.',
          'Folgen Sie den Zahlungsanweisungen auf dem Bildschirm, um den Kauf zu bestätigen.',
          'Sobald der Transaktionsstatus „Abgeschlossen“ (Completed) zeigt, senden Sie uns einen Screenshot zusammen mit Ihrer Bestellnummer.',
        ],
      },
      {
        id: 'coinbase',
        optionLabel: 'Option #3',
        name: 'Coinbase.com',
        tagline: 'Vertrauenswürdige europäische Börse für sofortige Krypto-Käufe und Transfers.',
        url: 'https://www.coinbase.com/',
        urlLabel: 'Coinbase.com öffnen',
        bestFor: 'Für bestehende Wallet-Nutzer',
        steps: [
          'Bestellen Sie auf fusionbars.eu/checkout und wählen Sie Kryptowährung, um automatisch {percent}% Rabatt zu sichern.',
          'Melden Sie sich in Ihrem Coinbase-Konto an (oder erstellen Sie eines) und kaufen Sie BTC, ETH oder BCH für Ihren rabattierten EUR-Betrag.',
          'Wählen Sie in Coinbase „Senden & Empfangen“ → „Senden“.',
          'Fügen Sie die exakte Wallet-Adresse von Fusion Mushroom Bars EU für Ihre Bestellung ein und bestätigen Sie den genauen Sendebetrag.',
          'Prüfen Sie die Netzwerkgebühr und klicken Sie auf „Jetzt senden“, um die Transaktion auszuführen.',
          'Erstellen Sie einen Screenshot, sobald die Übertragung als „Abgeschlossen“ markiert ist, und senden Sie ihn per WhatsApp oder E-Mail.',
        ],
      },
    ],
  },
  fr: {
    metaTitle: 'Comment acheter & payer en crypto (−{percent} %) | Fusion Mushroom Bars EU',
    metaDescription:
      'Guide étape par étape pour payer en Bitcoin (BTC), Ethereum (ETH) ou Bitcoin Cash (BCH) sur Fusion Mushroom Bars EU via MoonPay, buy.bitcoin.com ou Coinbase avec {percent} % de remise automatique.',
    breadcrumbHome: 'Accueil',
    breadcrumbCurrent: 'Payer en crypto',
    heroBadge: '−{percent} % automatique · Sans code promo',
    heroTitle: 'Comment acheter & payer en crypto (Économisez {percent} %)',
    heroIntroBeforeBrand: 'Payer en cryptomonnaie (BTC / ETH / BCH) sur',
    heroIntroAfterBrandBeforeDiscount: 'déduit automatiquement',
    heroIntroDiscountHighlight: '{percent} % de votre sous-total d’articles',
    heroIntroAfterDiscount:
      'au paiement (EUR). Vous n’avez pas encore de crypto ? Suivez l’une de nos 3 options simples ci-dessous.',
    heroShopCta: 'Commander & économiser {percent} %',
    heroSupportCta: 'Besoin d’aide ? Chat WhatsApp',
    providersEyebrow: 'Instructions de paiement — Choisissez votre prestataire',
    providerViewingLabel: 'Guide affiché',
    providerViewGuideLabel: 'Voir le guide étape par étape →',
    stepByStepSuffix: 'Étape par étape',
    howToPayWithPrefix: 'Comment payer avec',
    importantEyebrow: 'Dernière étape importante',
    importantTitle: 'Envoyez votre capture une fois « Terminé »',
    importantBodyBeforeStatus:
      'Une fois le paiement effectué, saisissez votre hash de transaction (TXID) sur la page de commande et envoyez-nous une capture d’écran dès que le statut indique',
    importantStatusWord: '« Terminé »',
    importantBodyAfterStatusBeforeRef: 'avec votre référence de commande (',
    importantBodyAfterRef: ') par WhatsApp ou e-mail pour une expédition immédiate depuis notre hub européen.',
    whatsappCta: 'Envoyer par WhatsApp',
    emailCta: 'Envoyer par e-mail',
    whatsappPrefill:
      'Bonjour Fusion Mushroom Bars EU, je souhaite envoyer la capture d’écran de mon paiement crypto terminé pour ma commande sur fusionbars.eu.',
    emailSubject: 'Preuve de paiement crypto — Fusion Mushroom Bars EU',
    trustItems: [
      '−{percent} % automatique en crypto',
      'BTC · ETH · BCH acceptés',
      'Expédition UE discrète & suivi par e-mail',
    ],
    providers: [
      {
        id: 'moonpay',
        optionLabel: 'Option n°1',
        name: 'MoonPay',
        tagline: 'Achat crypto rapide par carte, Apple Pay et virement SEPA en quelques minutes.',
        url: 'https://www.moonpay.com/buy',
        urlLabel: 'Ouvrir MoonPay.com',
        bestFor: 'Le plus rapide pour débuter',
        steps: [
          'Passez votre commande sur fusionbars.eu/checkout et sélectionnez Cryptomonnaie pour bénéficier automatiquement de {percent} % de remise sur les articles.',
          'Copiez le montant exact en EUR/crypto et l’adresse de portefeuille Fusion Mushroom Bars EU affichés sur votre écran ou e-mail de confirmation.',
          'Rendez-vous sur MoonPay.com, choisissez Bitcoin (BTC), Ethereum (ETH) ou Bitcoin Cash (BCH), puis saisissez le total remisé en EUR.',
          'Collez notre adresse de portefeuille Fusion Mushroom Bars EU comme adresse de destination (vérifiez chaque caractère).',
          'Effectuez la vérification rapide et payez par carte bancaire, Apple Pay ou virement SEPA.',
          'Dès que MoonPay affiche le statut « Completed / Terminé », faites une capture d’écran et envoyez-la-nous avec votre référence (FB-EU-...).',
        ],
      },
      {
        id: 'bitcoincom',
        optionLabel: 'Option n°2',
        name: 'buy.bitcoin.com',
        tagline: 'Achat direct de Bitcoin et cryptos envoyé directement sur notre portefeuille.',
        url: 'https://buy.bitcoin.com/',
        urlLabel: 'Ouvrir buy.bitcoin.com',
        bestFor: 'Transferts directs BTC / BCH',
        steps: [
          'Validez votre commande sur fusionbars.eu en choisissant Cryptomonnaie (remise de {percent} % appliquée automatiquement).',
          'Récupérez votre référence unique (FB-EU-...) et notre adresse de réception sur la confirmation de commande ou par e-mail.',
          'Allez sur buy.bitcoin.com, sélectionnez votre cryptomonnaie (BTC, ETH ou BCH) et entrez votre total remisé en EUR.',
          'Indiquez notre adresse de portefeuille Fusion Mushroom Bars EU comme adresse de réception.',
          'Suivez les instructions à l’écran pour confirmer votre achat.',
          'Lorsque le statut de la transaction indique « Completed / Terminé », envoyez-nous une capture d’écran avec votre numéro de commande.',
        ],
      },
      {
        id: 'coinbase',
        optionLabel: 'Option n°3',
        name: 'Coinbase.com',
        tagline: 'Plateforme européenne reconnue pour acheter et transférer vos cryptos instantanément.',
        url: 'https://www.coinbase.com/',
        urlLabel: 'Ouvrir Coinbase.com',
        bestFor: 'Utilisateurs ayant déjà un portefeuille',
        steps: [
          'Passez commande sur fusionbars.eu/checkout et sélectionnez Cryptomonnaie pour verrouiller votre remise automatique de {percent} %.',
          'Connectez-vous à votre compte Coinbase (ou créez-en un) et achetez des BTC, ETH ou BCH pour le montant remisé en EUR.',
          'Cliquez sur « Envoyer et recevoir » → « Envoyer » dans Coinbase.',
          'Collez l’adresse exacte de Fusion Mushroom Bars EU fournie pour votre commande et vérifiez le montant exact à envoyer.',
          'Vérifiez les frais réseau puis cliquez sur « Envoyer maintenant » pour diffuser la transaction.',
          'Prenez une capture d’écran une fois le transfert marqué « Terminé » et partagez-la via WhatsApp ou e-mail.',
        ],
      },
    ],
  },
  es: {
    metaTitle: 'Cómo comprar y pagar con cripto (Ahorra {percent}%) | Fusion Mushroom Bars EU',
    metaDescription:
      'Guía paso a paso para pagar con Bitcoin (BTC), Ethereum (ETH) o Bitcoin Cash (BCH) en Fusion Mushroom Bars EU con MoonPay, buy.bitcoin.com o Coinbase y ahorrar un {percent}% automáticamente.',
    breadcrumbHome: 'Inicio',
    breadcrumbCurrent: 'Cómo pagar con cripto',
    heroBadge: '{percent}% DTO. automático · Sin código promocional',
    heroTitle: 'Cómo comprar y pagar con cripto (Ahorra {percent}%)',
    heroIntroBeforeBrand: 'Pagar con criptomoneda (BTC / ETH / BCH) en',
    heroIntroAfterBrandBeforeDiscount: 'descuenta automáticamente un',
    heroIntroDiscountHighlight: '{percent}% del subtotal de tus productos',
    heroIntroAfterDiscount:
      'al finalizar la compra (EUR). ¿Aún no tienes cripto? Sigue una de nuestras 3 opciones sencillas a continuación.',
    heroShopCta: 'Comprar y ahorrar {percent}%',
    heroSupportCta: '¿Necesitas ayuda? Chat en WhatsApp',
    providersEyebrow: 'Instrucciones de pago — Elige tu proveedor',
    providerViewingLabel: 'Viendo instrucciones',
    providerViewGuideLabel: 'Ver guía paso a paso →',
    stepByStepSuffix: 'Paso a paso',
    howToPayWithPrefix: 'Cómo pagar con',
    importantEyebrow: 'Último paso importante',
    importantTitle: 'Envía tu captura cuando aparezca «Completado»',
    importantBodyBeforeStatus:
      'Tras realizar el pago, introduce el hash de transacción (TXID) en la pantalla del pedido y envíanos una captura de pantalla cuando el estado muestre',
    importantStatusWord: '«Completado»',
    importantBodyAfterStatusBeforeRef: 'junto con tu referencia de pedido (',
    importantBodyAfterRef: ') por WhatsApp o correo electrónico para un envío inmediato desde nuestro centro europeo.',
    whatsappCta: 'Enviar por WhatsApp',
    emailCta: 'Enviar por correo',
    whatsappPrefill:
      'Hola Fusion Mushroom Bars EU, quiero enviar la captura de mi pago en cripto completado para mi pedido en fusionbars.eu.',
    emailSubject: 'Comprobante de pago cripto — Fusion Mushroom Bars EU',
    trustItems: [
      '{percent}% DTO. automático en pagos cripto',
      'Aceptamos BTC · ETH · BCH',
      'Envío discreto en la UE y avisos por correo',
    ],
    providers: [
      {
        id: 'moonpay',
        optionLabel: 'Opción #1',
        name: 'MoonPay',
        tagline: 'Compra cripto en minutos con tarjeta, Apple Pay o transferencia SEPA.',
        url: 'https://www.moonpay.com/buy',
        urlLabel: 'Abrir MoonPay.com',
        bestFor: 'Lo más rápido para principiantes',
        steps: [
          'Realiza tu pedido en fusionbars.eu/checkout y selecciona Criptomoneda para recibir automáticamente un {percent}% de descuento en los productos.',
          'Copia el importe exacto en EUR/cripto y la dirección de cartera de Fusion Mushroom Bars EU de tu pantalla o correo de confirmación.',
          'Entra en MoonPay.com, elige Bitcoin (BTC), Ethereum (ETH) o Bitcoin Cash (BCH) e introduce el total con descuento en EUR.',
          'Pega nuestra dirección de cartera de Fusion Mushroom Bars EU como destino (comprueba cada carácter).',
          'Completa la verificación rápida y paga con tu tarjeta de débito/crédito, Apple Pay o transferencia SEPA.',
          'Cuando MoonPay muestre el estado «Completed / Completado», haz una captura y envíanosla con tu referencia de pedido (FB-EU-...).',
        ],
      },
      {
        id: 'bitcoincom',
        optionLabel: 'Opción #2',
        name: 'buy.bitcoin.com',
        tagline: 'Compra directa de Bitcoin y cripto enviada directamente a nuestra cartera.',
        url: 'https://buy.bitcoin.com/',
        urlLabel: 'Abrir buy.bitcoin.com',
        bestFor: 'Envíos directos de BTC / BCH',
        steps: [
          'Completa el pedido en fusionbars.eu seleccionando Criptomoneda (el descuento del {percent}% se aplica automáticamente).',
          'Obtén tu referencia única (FB-EU-...) y nuestra dirección de recepción en la confirmación del pedido o en tu correo.',
          'Visita buy.bitcoin.com, elige tu criptomoneda (BTC, ETH o BCH) e introduce el total con descuento en EUR.',
          'Introduce nuestra dirección de cartera de Fusion Mushroom Bars EU como dirección de destino.',
          'Sigue las instrucciones en pantalla para confirmar tu compra.',
          'Cuando el estado de la transacción indique «Completed / Completado», envíanos una captura junto con tu número de pedido.',
        ],
      },
      {
        id: 'coinbase',
        optionLabel: 'Opción #3',
        name: 'Coinbase.com',
        tagline: 'Exchange europeo de confianza para comprar y transferir cripto al instante.',
        url: 'https://www.coinbase.com/',
        urlLabel: 'Abrir Coinbase.com',
        bestFor: 'Usuarios que ya tienen cartera',
        steps: [
          'Haz tu pedido en fusionbars.eu/checkout y selecciona Criptomoneda para asegurar tu {percent}% de descuento automático.',
          'Inicia sesión en tu cuenta de Coinbase (o crea una) y compra BTC, ETH o BCH por el importe con descuento en EUR.',
          'Selecciona «Enviar y recibir» → «Enviar» en Coinbase.',
          'Pega la dirección exacta de Fusion Mushroom Bars EU asignada a tu pedido y confirma la cantidad exacta a enviar.',
          'Revisa la comisión de red y pulsa «Enviar ahora» para emitir la transacción.',
          'Haz una captura cuando la transferencia figure como «Completada» y compártela con nosotros por WhatsApp o correo.',
        ],
      },
    ],
  },
  it: {
    metaTitle: 'Come acquistare e pagare in crypto (Risparmia {percent}%) | Fusion Mushroom Bars EU',
    metaDescription:
      'Guida passo dopo passo per pagare con Bitcoin (BTC), Ethereum (ETH) o Bitcoin Cash (BCH) su Fusion Mushroom Bars EU tramite MoonPay, buy.bitcoin.com o Coinbase con il {percent}% di sconto automatico.',
    breadcrumbHome: 'Home',
    breadcrumbCurrent: 'Come pagare in crypto',
    heroBadge: '{percent}% di sconto automatico · Nessun codice richiesto',
    heroTitle: 'Come acquistare e pagare in crypto (Risparmia {percent}%)',
    heroIntroBeforeBrand: 'Pagando in criptovaluta (BTC / ETH / BCH) su',
    heroIntroAfterBrandBeforeDiscount: 'ottieni automaticamente il',
    heroIntroDiscountHighlight: '{percent}% di sconto sul subtotale dei prodotti',
    heroIntroAfterDiscount:
      'al checkout (EUR). Non hai ancora criptovalute? Segui una delle 3 opzioni semplici qui sotto.',
    heroShopCta: 'Acquista e risparmia {percent}%',
    heroSupportCta: 'Serve aiuto? Chatta su WhatsApp',
    providersEyebrow: 'Istruzioni di pagamento — Scegli il tuo provider',
    providerViewingLabel: 'Istruzioni attive',
    providerViewGuideLabel: 'Vedi guida passo dopo passo →',
    stepByStepSuffix: 'Passo dopo passo',
    howToPayWithPrefix: 'Come pagare con',
    importantEyebrow: 'Ultimo passaggio importante',
    importantTitle: 'Invia lo screenshot appena risulta «Completato»',
    importantBodyBeforeStatus:
      'Dopo il pagamento, inserisci l’hash della transazione (TXID) nella schermata dell’ordine e inviaci uno screenshot appena lo stato mostra',
    importantStatusWord: '«Completato»',
    importantBodyAfterStatusBeforeRef: 'insieme al tuo riferimento ordine (',
    importantBodyAfterRef: ') via WhatsApp o e-mail per la spedizione immediata dal nostro hub europeo.',
    whatsappCta: 'Invia su WhatsApp',
    emailCta: 'Invia via e-mail',
    whatsappPrefill:
      'Ciao Fusion Mushroom Bars EU, sono pronto a inviare lo screenshot del mio pagamento crypto completato per il mio ordine su fusionbars.eu.',
    emailSubject: 'Screenshot pagamento crypto — Fusion Mushroom Bars EU',
    trustItems: [
      '{percent}% di sconto automatico in crypto',
      'BTC · ETH · BCH accettati',
      'Spedizione UE discreta e aggiornamenti via e-mail',
    ],
    providers: [
      {
        id: 'moonpay',
        optionLabel: 'Opzione #1',
        name: 'MoonPay',
        tagline: 'Acquisto rapido in cripto con carta, Apple Pay e bonifico SEPA in pochi minuti.',
        url: 'https://www.moonpay.com/buy',
        urlLabel: 'Apri MoonPay.com',
        bestFor: 'Più veloce per chi inizia',
        steps: [
          'Effettua l’ordine su fusionbars.eu/checkout e seleziona Criptovaluta per ricevere automaticamente il {percent}% di sconto sui prodotti.',
          'Copia l’importo esatto in EUR/crypto e l’indirizzo wallet di Fusion Mushroom Bars EU dalla schermata o e-mail di conferma.',
          'Vai su MoonPay.com, seleziona Bitcoin (BTC), Ethereum (ETH) o Bitcoin Cash (BCH) e inserisci il totale scontato in EUR.',
          'Incolla il nostro indirizzo wallet Fusion Mushroom Bars EU come destinatario (controlla ogni carattere).',
          'Completa la verifica rapida e paga con carta di debito/credito, Apple Pay o bonifico SEPA.',
          'Quando MoonPay mostra lo stato «Completed / Completato», fai uno screenshot e inviacelo con il numero d’ordine (FB-EU-...).',
        ],
      },
      {
        id: 'bitcoincom',
        optionLabel: 'Opzione #2',
        name: 'buy.bitcoin.com',
        tagline: 'Acquisto diretto di Bitcoin e crypto inviato direttamente al nostro wallet.',
        url: 'https://buy.bitcoin.com/',
        urlLabel: 'Apri buy.bitcoin.com',
        bestFor: 'Trasferimenti diretti BTC / BCH',
        steps: [
          'Completa il checkout su fusionbars.eu selezionando Criptovaluta (lo sconto del {percent}% viene applicato automaticamente).',
          'Recupera il tuo riferimento ordine (FB-EU-...) e il nostro indirizzo wallet dalla conferma ordine o dall’e-mail.',
          'Vai su buy.bitcoin.com, scegli la criptovaluta (BTC, ETH o BCH) e inserisci il totale scontato in EUR.',
          'Inserisci il nostro indirizzo wallet Fusion Mushroom Bars EU come indirizzo di ricezione.',
          'Segui le istruzioni sullo schermo per confermare l’acquisto.',
          'Quando lo stato della transazione indica «Completed / Completato», inviaci uno screenshot insieme al numero d’ordine.',
        ],
      },
      {
        id: 'coinbase',
        optionLabel: 'Opzione #3',
        name: 'Coinbase.com',
        tagline: 'Exchange europeo affidabile per acquisti e trasferimenti crypto immediati.',
        url: 'https://www.coinbase.com/',
        urlLabel: 'Apri Coinbase.com',
        bestFor: 'Per chi ha già un wallet',
        steps: [
          'Effettua l’ordine su fusionbars.eu/checkout e seleziona Criptovaluta per bloccare il {percent}% di sconto automatico.',
          'Accedi al tuo account Coinbase (o creane uno) e acquista BTC, ETH o BCH per l’importo scontato in EUR.',
          'Seleziona «Invia e ricevi» → «Invia» su Coinbase.',
          'Incolla l’indirizzo esatto di Fusion Mushroom Bars EU mostrato per il tuo ordine e conferma l’importo esatto da inviare.',
          'Controlla la commissione di rete e clicca su «Invia ora» per confermare la transazione.',
          'Fai uno screenshot appena il trasferimento risulta «Completato» e condividilo con noi via WhatsApp o e-mail.',
        ],
      },
    ],
  },
  nl: {
    metaTitle: 'Hoe kopen & betalen met crypto (Bespaar {percent}%) | Fusion Mushroom Bars EU',
    metaDescription:
      'Stapsgewijze handleiding voor betalen met Bitcoin (BTC), Ethereum (ETH) of Bitcoin Cash (BCH) bij Fusion Mushroom Bars EU via MoonPay, buy.bitcoin.com of Coinbase met {percent}% automatische korting.',
    breadcrumbHome: 'Home',
    breadcrumbCurrent: 'Betalen met crypto',
    heroBadge: 'Automatisch {percent}% korting · Geen kortingscode nodig',
    heroTitle: 'Hoe kopen & betalen met crypto (Bespaar {percent}%)',
    heroIntroBeforeBrand: 'Betalen met cryptocurrency (BTC / ETH / BCH) op',
    heroIntroAfterBrandBeforeDiscount: 'trekt bij het afrekenen automatisch',
    heroIntroDiscountHighlight: '{percent}% korting van uw productsubtotaal',
    heroIntroAfterDiscount:
      'af (EUR). Nog geen crypto? Volg een van onze 3 eenvoudige betaalopties hieronder.',
    heroShopCta: 'Shop & bespaar {percent}%',
    heroSupportCta: 'Hulp nodig? Chat op WhatsApp',
    providersEyebrow: 'Betaalinstructies — Kies uw aanbieder',
    providerViewingLabel: 'Instructies geopend',
    providerViewGuideLabel: 'Bekijk stapsgewijze handleiding →',
    stepByStepSuffix: 'Stap voor stap',
    howToPayWithPrefix: 'Betalen met',
    importantEyebrow: 'Belangrijke laatste stap',
    importantTitle: 'Stuur uw screenshot zodra de status “Voltooid” is',
    importantBodyBeforeStatus:
      'Vul na de betaling uw transactiehash (TXID) in op de bestelpagina en stuur ons een screenshot zodra de status',
    importantStatusWord: '“Voltooid”',
    importantBodyAfterStatusBeforeRef: 'toont, samen met uw bestelreferentie (',
    importantBodyAfterRef: ') via WhatsApp of e-mail voor directe verzending vanuit onze Europese hub.',
    whatsappCta: 'Verstuur via WhatsApp',
    emailCta: 'E-mail screenshot',
    whatsappPrefill:
      'Hallo Fusion Mushroom Bars EU, ik wil graag de screenshot van mijn voltooide cryptobetaling sturen voor mijn bestelling op fusionbars.eu.',
    emailSubject: 'Crypto betaalbewijs — Fusion Mushroom Bars EU',
    trustItems: [
      'Automatisch {percent}% korting op crypto-orders',
      'BTC · ETH · BCH geaccepteerd',
      'Discrete EU-verzending & e-mailupdates',
    ],
    providers: [
      {
        id: 'moonpay',
        optionLabel: 'Optie #1',
        name: 'MoonPay',
        tagline: 'Snel crypto kopen met pinpas, creditcard, Apple Pay & SEPA-overschrijving in enkele minuten.',
        url: 'https://www.moonpay.com/buy',
        urlLabel: 'Open MoonPay.com',
        bestFor: 'Snelst voor nieuwe kopers',
        steps: [
          'Plaats uw bestelling op fusionbars.eu/checkout en kies Cryptocurrency om automatisch {percent}% korting op het productsubtotaal te krijgen.',
          'Kopieer het exacte EUR-/cryptobedrag en het Fusion Mushroom Bars EU-walletadres uit uw orderbevestiging of e-mail.',
          'Ga naar MoonPay.com, kies Bitcoin (BTC), Ethereum (ETH) of Bitcoin Cash (BCH) en vul uw totaalbedrag met korting in EUR in.',
          'Plak ons Fusion Mushroom Bars EU-walletadres als bestemmingsadres (controleer elk teken).',
          'Voltooi de korte verificatie en betaal met betaalpas/creditcard, Apple Pay of SEPA-bankoverschrijving.',
          'Zodra MoonPay de status “Completed / Voltooid” toont, maakt u een screenshot en stuurt u die met uw bestelreferentie (FB-EU-...).',
        ],
      },
      {
        id: 'bitcoincom',
        optionLabel: 'Optie #2',
        name: 'buy.bitcoin.com',
        tagline: 'Eenvoudig direct Bitcoin & crypto kopen, rechtstreeks naar onze wallet verzonden.',
        url: 'https://buy.bitcoin.com/',
        urlLabel: 'Open buy.bitcoin.com',
        bestFor: 'Directe BTC- / BCH-overboekingen',
        steps: [
          'Rond het afrekenen op fusionbars.eu af met Cryptocurrency ({percent}% korting wordt automatisch verrekend).',
          'Noteer uw unieke bestelreferentie (FB-EU-...) en ons ontvangstadres uit uw orderbevestiging of e-mail.',
          'Ga naar buy.bitcoin.com, kies uw cryptocurrency (BTC, ETH of BCH) en voer uw verlaagde EUR-totaalbedrag in.',
          'Vul ons Fusion Mushroom Bars EU-walletadres in als ontvangstadres.',
          'Volg de betaalinstructies op het scherm om uw aankoop te bevestigen.',
          'Wanneer de transactiestatus “Completed / Voltooid” aangeeft, stuurt u ons een screenshot samen met uw bestelnummer.',
        ],
      },
      {
        id: 'coinbase',
        optionLabel: 'Optie #3',
        name: 'Coinbase.com',
        tagline: 'Vertrouwde Europese exchange voor directe crypto-aankopen en wallet-overboekingen.',
        url: 'https://www.coinbase.com/',
        urlLabel: 'Open Coinbase.com',
        bestFor: 'Bestaande crypto-gebruikers',
        steps: [
          'Plaats uw bestelling op fusionbars.eu/checkout en selecteer Cryptocurrency voor uw automatische {percent}% korting.',
          'Log in op uw Coinbase-account (of maak er een aan) en koop BTC, ETH of BCH voor het verlaagde EUR-orderbedrag.',
          'Kies “Verzenden & ontvangen” → “Verzenden” in Coinbase.',
          'Plak het exacte Fusion Mushroom Bars EU-walletadres voor uw bestelling en bevestig het exacte cryptobedrag.',
          'Controleer de netwerkkosten en klik op “Nu verzenden” om de transactie te versturen.',
          'Maak een screenshot zodra de overboeking als “Voltooid” wordt gemarkeerd en deel deze via WhatsApp of e-mail.',
        ],
      },
    ],
  },
};

export function interpolatePercent(text: string, percent: number): string {
  return text.replace(/\{percent\}/g, String(percent));
}

export function getCryptoGuideDictionary(locale: LocaleCode = DEFAULT_LOCALE): CryptoGuideDictionary {
  return CRYPTO_GUIDE_DICTIONARIES[locale] || CRYPTO_GUIDE_DICTIONARIES.en;
}
