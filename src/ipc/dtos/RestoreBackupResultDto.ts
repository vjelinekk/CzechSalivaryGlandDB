export type RestoreRejectionReason = 'corrupted' | 'incompatible'

export type RestoreBackupResultDto =
    | { status: 'restored' }
    | { status: 'canceled' }
    | { status: 'rejected'; reason: RestoreRejectionReason }
