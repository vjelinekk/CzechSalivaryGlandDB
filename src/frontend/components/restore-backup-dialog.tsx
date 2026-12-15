import React, { useState } from 'react'
import { RestoreRejectionReason } from '../../ipc/dtos/RestoreBackupResultDto'
import { appTranslationKeys } from '../translations'
import MessageDialog from './message-dialog'

const rejectionMessages: Record<RestoreRejectionReason, appTranslationKeys> = {
    corrupted: appTranslationKeys.databaseRestoreCorrupted,
    incompatible: appTranslationKeys.databaseRestoreIncompatible,
}

interface RestoreBackupDialogProps {
    open: boolean
    onClose: () => void
}

const RestoreBackupDialog: React.FC<RestoreBackupDialogProps> = ({
    open,
    onClose,
}) => {
    const [errorMessage, setErrorMessage] = useState<appTranslationKeys | null>(
        null
    )

    const handleConfirm = async () => {
        onClose()
        try {
            const result = await window.backUp.loadBackUp()
            if (result.status === 'restored') {
                window.location.reload()
            } else if (result.status === 'rejected') {
                setErrorMessage(rejectionMessages[result.reason])
            }
        } catch (err) {
            console.error(err)
            setErrorMessage(appTranslationKeys.databaseRestoreFailed)
        }
    }

    return (
        <>
            {open && (
                <MessageDialog
                    title={appTranslationKeys.databaseRestore}
                    message={appTranslationKeys.databaseRestoreWarning}
                    onConfirm={handleConfirm}
                />
            )}
            {errorMessage && (
                <MessageDialog
                    title={appTranslationKeys.databaseRestoreRejected}
                    message={errorMessage}
                    onConfirm={() => setErrorMessage(null)}
                />
            )}
        </>
    )
}

export default RestoreBackupDialog
