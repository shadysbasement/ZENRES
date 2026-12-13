// Everything teammates need to point at. Change HUB here if the hub moves to a domain.
export const SITE = 'https://podspace-hub.vercel.app'
export const HUB = 'https://139-84-168-113.sslip.io'
export const HUB_HOST = HUB.replace(/^https?:\/\//, '')
// Served by the site's middleware, which redirects to a signed, expiring hub link.
export const DOWNLOAD_URL = '/__download'
// The file on the hub keeps its old name until a renamed build is published there.
export const FILE_NAME = 'ZENRES-Development-Hub.AppImage'
export const VERSION = '1.4.0'
export const SIZE_MB = 124
export const SHA256 = 'ca0c49ce252a6e6db3591128af5aff7db04720020cad75cb29d5295d93bf9aed'
export const ADMIN = 'Sufyan'
