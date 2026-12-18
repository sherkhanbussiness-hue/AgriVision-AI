// Keyed by the workbook headers so a translated label never changes an input name.
const definitions = {
  Area: ['Area','رقبہ','Number of pixels inside the bean.','دانے کے اندر پکسلز کی تعداد۔'],
  Perimeter: ['Perimeter','محیط','Length of the outer boundary in pixels.','دانے کی بیرونی لکیر کی لمبائی، پکسلز میں۔'],
  MajorAxisLength: ['Major axis length','لمبائی','Length of the fitted ellipse along its longest axis.','دانے کے گرد بننے والی بیضوی شکل کے لمبے محور کی لمبائی۔'],
  MinorAxisLength: ['Minor axis length','چوڑائی','Width of that ellipse across the shorter axis.','بیضوی شکل کے چھوٹے محور کی لمبائی۔'],
  AspectRation: ['Aspect ratio','لمبائی اور چوڑائی کا تناسب','Major axis length divided by minor axis length.','لمبائی کو چوڑائی سے تقسیم کریں۔'],
  Eccentricity: ['Eccentricity','بیضوی پن','How far the ellipse departs from a circle.','بیضوی شکل دائرے سے کتنی مختلف ہے۔'],
  ConvexArea: ['Convex area','بیرونی حصار کا رقبہ','Area inside a tight convex outline around the bean.','دانے کے گرد تنے ہوئے حصار کا رقبہ۔'],
  EquivDiameter: ['Equivalent diameter','مساوی قطر','Diameter of a circle with the same area.','اسی رقبے والے دائرے کا قطر۔'],
  Extent: ['Extent','گھیراؤ','Fraction of the bounding rectangle occupied by the bean.','دانے کے گرد مستطیل کا وہ حصہ جس میں دانہ موجود ہے۔'],
  Solidity: ['Solidity','ٹھوس پن','Bean area divided by convex area.','دانے کے رقبے اور بیرونی حصار کے رقبے کا تناسب۔'],
  roundness: ['Roundness','گولائی','Four times π times area divided by perimeter squared.','رقبے کو چار اور پائی سے ضرب دے کر محیط کے مربع سے تقسیم کریں۔'],
  Compactness: ['Compactness','یکجائی','Equivalent diameter divided by major axis length.','مساوی قطر اور لمبے محور کا تناسب۔'],
  ShapeFactor1: ['Shape factor 1','شکل کا عامل ۱','Major axis length divided by area.','لمبائی اور رقبے کا تناسب۔'],
  ShapeFactor2: ['Shape factor 2','شکل کا عامل ۲','Area divided by the cube of major axis length.','رقبے کو لمبائی کی تیسری قوت سے تقسیم کریں۔'],
  ShapeFactor3: ['Shape factor 3','شکل کا عامل ۳','Square of compactness.','یکجائی کا مربع۔'],
  ShapeFactor4: ['Shape factor 4','شکل کا عامل ۴','Bean area divided by the area of the fitted ellipse.','دانے اور بیضوی شکل کے رقبوں کا تناسب۔'],
}

export function measurement(name, t) {
  const [en, ur, definition, translation] = definitions[name]
  return { name: t(en, ur), description: t(definition, translation) }
}

const advice = {
  too_large: ['is too large. Check the units and exponent.', 'یہ عدد بہت بڑا ہے۔ پیمائش کی اکائی اور دس کی قوت چیک کریں۔'],
  nonpositive: ['must be greater than zero.', 'صفر سے بڑا عدد درج کریں۔'],
  nonfinite: ['must be finite.', 'محدود عدد درج کریں۔'],
  nonnumeric: ['must be a number.', 'عدد درج کریں۔'],
  missing: ['is required.', 'یہ پیمائش درج کریں۔'],
}

export function measurementProblem({ fields, reason, row }, t) {
  const key = fields?.[0]
  if (!Object.hasOwn(definitions, key) || !Object.hasOwn(advice, reason)) return null
  const field = measurement(key, t).name
  const [en, ur] = advice[reason]
  const prefix = row ? t('Row ' + row + ': ', 'قطار ' + row + '، ') : ''
  return prefix + field + t(' ' + en, ' — ' + ur)
}

// A CSV cell can only be corrected by choosing a replacement file.
export function correctionTarget(mode, error) {
  if (!error) return null
  const field = error.fields?.[0]
  if (mode === 'manual' && Object.hasOwn(definitions, field)) return field
  if (mode === 'csv' && (error.message === 'file' || (error.status >= 400 && error.status < 500))) {
    return 'file'
  }
  return 'retry'
}
