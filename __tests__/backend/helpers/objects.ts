export const omit = <T extends object>(object: T, key: string): T => {
    const copy = { ...object }
    delete copy[key as keyof T]
    return copy
}
