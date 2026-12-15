import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
} from '@mui/material'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RestoreRejectionReason } from '../../ipc/dtos/RestoreBackupResultDto'
import { appTranslationKeys } from '../translations'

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
    const { t } = useTranslation()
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
            <Dialog open={open}>
                <DialogTitle>
                    {t(appTranslationKeys.databaseRestore)}
                </DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        {t(appTranslationKeys.databaseRestoreWarning)}
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleConfirm}>
                        {t(appTranslationKeys.understand)}
                    </Button>
                </DialogActions>
            </Dialog>
            {errorMessage && (
                <Dialog open>
                    <DialogTitle>
                        {t(appTranslationKeys.databaseRestoreRejected)}
                    </DialogTitle>
                    <DialogContent>
                        <DialogContentText>{t(errorMessage)}</DialogContentText>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setErrorMessage(null)}>
                            {t(appTranslationKeys.understand)}
                        </Button>
                    </DialogActions>
                </Dialog>
            )}
        </>
    )
}

export default RestoreBackupDialog
