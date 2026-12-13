export const accountPasswordMinLength=8,accountPasswordMaxLength=128;
export const accountPasswordHint=`Usa entre ${accountPasswordMinLength} y ${accountPasswordMaxLength} caracteres.`;
export function validAccountPassword(value:unknown):value is string{
 return typeof value==='string'&&Array.from(value).length>=accountPasswordMinLength&&Array.from(value).length<=accountPasswordMaxLength;
}
