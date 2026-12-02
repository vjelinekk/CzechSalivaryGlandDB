import { CellValue, Workbook, Worksheet } from 'exceljs'

export type SheetRow = Record<string, CellValue>

const headersOf = (worksheet: Worksheet): string[] =>
    worksheet.getRow(1).values as string[]

// Rows of the first worksheet below the header, keyed by the header.
export const readSheet = async (file: string): Promise<SheetRow[]> => {
    const workbook = new Workbook()
    await workbook.xlsx.readFile(file)
    const worksheet = workbook.getWorksheet(1)
    const headers = headersOf(worksheet)
    const rows: SheetRow[] = []
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return
        rows.push(
            Object.fromEntries(
                headers.flatMap((header, column) =>
                    header ? [[header, row.getCell(column).value]] : []
                )
            )
        )
    })
    return rows
}

export const editSheet = async (
    file: string,
    edit: (worksheet: Worksheet) => void
): Promise<void> => {
    const workbook = new Workbook()
    await workbook.xlsx.readFile(file)
    edit(workbook.getWorksheet(1))
    await workbook.xlsx.writeFile(file)
}

export const setCell = (
    worksheet: Worksheet,
    rowNumber: number,
    header: string,
    value: CellValue
): void => {
    worksheet
        .getRow(rowNumber)
        .getCell(headersOf(worksheet).indexOf(header)).value = value
}
