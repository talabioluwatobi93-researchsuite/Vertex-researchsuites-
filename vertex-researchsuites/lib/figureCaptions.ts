import JSZip from 'jszip'

export async function addFigureCaptions(file: any): Promise<any> {
  const zip = await JSZip.loadAsync(file)
  const xml = await zip.file('word/document.xml')!.async('string')
  let title = ''
  let n = 0
  const next = xml.replace(/<w:p(?: [^>]*[^/>])?>[\s\S]*?<\/w:p>/g, (para) => {
    const text = (para.match(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('')
    const table = text.match(/^Table \d+\.\s*([\s\S]*)/)
    if (table) title = table[1].replace(/\s*\(N valid[\s\S]*$/, '').replace(/Demographic information\.\s*\d*\.?\s*/, '')
    if (!para.includes('<w:drawing')) return para
    n += 1
    const name = title
      .replace(/^Frequency Distribution for /, 'Distribution of Respondents by ')
      .replace(/^Item Descriptives for /, 'Mean Item Scores for ')
    return '<w:p><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:r><w:rPr><w:b/><w:i/></w:rPr><w:t xml:space="preserve">Figure ' + n + '. ' + name + '</w:t></w:r></w:p>' + para
  })
  zip.file('word/document.xml', next)
  return zip.generateAsync({ type: typeof Blob !== 'undefined' && file instanceof Blob ? 'blob' : 'nodebuffer' })
}
