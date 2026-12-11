/** Keep in sync with security-bot/extensions.js KNOWN_EXTENSIONS */
export const KNOWN_EXTENSIONS: Record<string, { name: string; wallet: boolean }> = {
  nkbihfbeogaeaoehlefnkodbefgpgknn: { name: 'MetaMask', wallet: true },
  bfnaelmomeimhlpmgjnjophhpkkoljpa: { name: 'Phantom', wallet: true },
  hnfanknocfeofbddgcijnmhnfnkdnaad: { name: 'Coinbase Wallet', wallet: true },
  egjidjbpglichdcondbcbdnbeeppgdph: { name: 'Trust Wallet', wallet: true },
  acmacodkjbdgmoleebolmdjonilkdbch: { name: 'Rabby', wallet: true },
  odbfpeeihdkbihmopkbjmoonfanlbfcl: { name: 'Brave Wallet', wallet: true },
  mcohilncbfahbmgdjkbpemcciiolgcge: { name: 'OKX Wallet', wallet: true },
  jiidiaalihmmhddjgbnbgdfflelocpak: { name: 'Bitget Wallet', wallet: true },
  dmkamcknogkgcbfhmkoldjiikbfpiiid: { name: 'Keplr', wallet: true },
  bhhhlbepdkbapadjdnnojkbgioiodbic: { name: 'Solflare', wallet: true },
  fhbohimaelbohpjbbldcngcnapndodjp: { name: 'Binance Wallet', wallet: true },
  aiifbnbfobpmeekipheeijimdpnlpgpp: { name: 'Terra Station', wallet: true },
  hmeobnfnfcmdkdcmlblgagmfpfboamaf: { name: 'XDEFI', wallet: true },
  fnjhmkhhmkbjkkabndcnnogagogbneec: { name: 'Ronin Wallet', wallet: true },
  agoakfejjabomempkjlepdflameeogdb: { name: 'Frame', wallet: true },
  opfgelmcmbiajamepnmloijbpoleiama: { name: 'Rainbow Wallet', wallet: true },
};

export function knownExtension(id: string) {
  return KNOWN_EXTENSIONS[id.toLowerCase()] ?? null;
}
