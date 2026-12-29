// Every word the program shows. English is the key; add a language by adding a table.
const I18N = (() => {
  const tr = {
    'My books': 'Kitaplarım', 'Open a book': 'Kitap aç', 'Settings': 'Ayarlar', 'Continue reading': 'Okumaya devam et', 'Contents': 'İçindekiler', 'Search': 'Ara', 'Back': 'Geri', 'Next': 'İleri', 'Close': 'Kapat', 'Cancel': 'Vazgeç', 'OK': 'Tamam',
    'No books yet. Press Open a book and choose an EPUB file.': 'Henüz kitap yok. Kitap aç düğmesine basıp bir EPUB dosyası seçin.',
    'Drop the book here': 'Kitabı buraya bırakın', 'Remove': 'Kaldır', 'Remove {0} from this list? Your own file is not touched.': '{0} bu listeden kaldırılsın mı? Kendi dosyanıza dokunulmaz.', 'Not started': 'Başlanmadı', '{0}% read': '%{0} okundu', 'Page {0} of {1}': 'Sayfa {0} / {1}',
    'Bookmark': 'Yer imi', 'Bookmarked': 'Yer imi kondu', 'Bookmarks': 'Yer imleri', 'Chapters': 'Bölümler', 'No bookmarks yet.': 'Henüz yer imi yok.',
    'Lock settings': 'Ayarları kilitle', 'Unlock settings': 'Ayarların kilidini aç', 'To unlock, type {0}': 'Kilidi açmak için {0} yazın', 'That number is different. Try again.': 'Sayı farklı. Yeniden deneyin.',
    'Settings are now locked. Reading still works as before.': 'Ayarlar kilitlendi. Okuma eskisi gibi devam eder.',
    'Text size': 'Yazı boyutu', 'Smaller text': 'Yazıyı küçült', 'Larger text': 'Yazıyı büyüt', 'Find my size': 'Boyutumu bul', 'Colours': 'Renkler', 'Compare colours': 'Renkleri karşılaştır',
    'Black on white': 'Beyaz üstüne siyah', 'White on black': 'Siyah üstüne beyaz', 'Yellow on black': 'Siyah üstüne sarı', 'Black on pale yellow': 'Açık sarı üstüne siyah',
    'Yellow on dark blue': 'Koyu mavi üstüne sarı', 'White on dark blue': 'Koyu mavi üstüne beyaz', 'Green on black': 'Siyah üstüne yeşil', 'Orange on black': 'Siyah üstüne turuncu', 'Black on pale blue': 'Açık mavi üstüne siyah', 'Black on pale green': 'Açık yeşil üstüne siyah', 'Black on light grey': 'Açık gri üstüne siyah', 'Light grey on dark grey': 'Koyu gri üstüne açık gri',
    'None of these': 'Hiçbiri', 'Colours {0} of {1}': 'Renkler {0} / {1}', 'Your favourites. Which is easiest to read?': 'Seçtikleriniz. Hangisi en kolay okunuyor?', 'Full screen': 'Tam ekran', 'Leave full screen': 'Tam ekrandan çık',
    'This browser isn’t keeping books. They will be gone when you close this page.': 'Bu tarayıcı kitapları saklamıyor. Bu sayfayı kapatınca silinirler.',
    'Picture': 'Resim', 'The book couldn’t be saved. There may be too little free space.': 'Kitap kaydedilemedi. Yeterli boş yer olmayabilir.',
    'Add note': 'Not ekle', 'Open note': 'Notu aç', 'Note': 'Not', 'Notes': 'Notlar', 'No notes yet.': 'Henüz not yok.', 'Write your note here': 'Notunuzu buraya yazın', 'Your note is saved as you type.': 'Notunuz siz yazarken kaydedilir.', 'Done': 'Bitti', 'Remove note': 'Notu sil', 'Remove this note?': 'Bu not silinsin mi?', 'Your notes in it ({0}) will be deleted too.': 'İçindeki notlarınız ({0}) da silinecek.',
    'Return to my place': 'Kaldığım yere dön', 'Enlarge picture': 'Resmi büyüt', 'Smaller picture': 'Resmi küçült', 'Larger picture': 'Resmi daha da büyüt',
    'Paragraphs on a page': 'Sayfadaki paragraf sayısı', '1 or 2': '1 veya 2', 'As many as fit': 'Sığdığı kadar', 'Font': 'Yazı tipi', 'Letters': 'Harfler', 'All text bold': 'Bütün yazı kalın', 'Italics as bold': 'İtalik yerine kalın',
    'Line spacing': 'Satır aralığı', 'Word spacing': 'Sözcük aralığı', 'Letter spacing': 'Harf aralığı', 'Tight': 'Dar', 'Medium': 'Orta', 'Wide': 'Geniş', 'Double': 'Çift', 'Normal': 'Normal',
    'Program': 'Program', 'Language': 'Dil', 'Large buttons': 'Büyük düğmeler', 'Extra large buttons': 'Çok büyük düğmeler', 'Open books in full screen': 'Kitapları tam ekranda aç',
    'Words to find': 'Aranacak sözcükler', 'Searching…': 'Aranıyor…', 'Nothing found.': 'Bir şey bulunamadı.', '{0} found': '{0} sonuç', 'First {0} shown': 'İlk {0} sonuç gösteriliyor',
    'Opening the book…': 'Kitap açılıyor…', 'Choose a book': 'Bir kitap seçin', 'The book couldn’t be opened.': 'Kitap açılamadı.', 'The app’s copy of this book is missing. Open the book again from your own file.': 'Uygulamadaki kopya bulunamadı. Kitabı kendi dosyanızdan yeniden açın.',
    'Your changes couldn’t be saved. The disk may be full.': 'Değişiklikler kaydedilemedi. Disk dolu olabilir.',
    'This book has fixed page layouts, like a comic or a textbook. It may not read well in large print.': 'Bu kitabın sayfa düzeni sabit, çizgi roman veya ders kitabı gibi. Büyük yazıyla rahat okunmayabilir.',
    'This is a Kindle MOBI or AZW3 file. Convert it to EPUB in Calibre first, then open the EPUB here.': 'Bu bir Kindle MOBI veya AZW3 dosyası. Önce Calibre ile EPUB biçimine dönüştürün, sonra burada açın.',
    'This file isn’t a readable EPUB. It may be damaged or incomplete.': 'Bu dosya okunabilir bir EPUB değil. Bozuk veya eksik olabilir.',
    'This book is protected with DRM, so it can’t be edited.': 'Bu kitap kopya korumalı (DRM), bu yüzden açılamıyor.', 'This book is protected with DRM, so it can’t be opened.': 'Bu kitap kopya korumalı (DRM), bu yüzden açılamıyor.',
    'Sit where you normally read. Wear your reading glasses if you use them.': 'Her zaman okuduğunuz yere oturun. Kullanıyorsanız okuma gözlüğünüzü takın.',
    'Read each sentence aloud at your normal pace, then press Done or the space bar.': 'Her cümleyi normal hızınızda sesli okuyun, sonra Bitti düğmesine veya boşluk tuşuna basın.',
    'The words get smaller until they are too hard to read. It takes about two minutes. This is not an eye exam.': 'Yazılar okunamayacak kadar küçülene dek küçülür. Yaklaşık iki dakika sürer. Bu bir göz muayenesi değildir.',
    'Start': 'Başla', 'I can’t read this': 'Bunu okuyamıyorum', 'Did you read it all?': 'Hepsini okudunuz mu?', 'Yes': 'Evet', 'Missed 1 or 2 words': '1-2 sözcük kaçırdım', 'Missed more': 'Daha çok kaçırdım',
    'Larger text may not be enough': 'Büyük yazı yeterli olmayabilir', 'Try sitting closer to the screen and test again. Read aloud can also help, and a low vision specialist can suggest stronger aids.': 'Ekrana daha yakın oturup yeniden deneyin. Az görme uzmanı daha güçlü yardımcılar önerebilir.',
    'Suggested size: {0}%': 'Önerilen boyut: %{0}', 'Reading stayed near full speed down to {0}%, on this screen at this distance.': 'Bu ekranda ve bu uzaklıkta, %{0} boyuta kadar tam hıza yakın okudunuz.',
    'Reading was fastest at the largest size this screen could show. A larger size, a larger screen or sitting closer may be better still.': 'En hızlı okuma, ekrana sığan en büyük boyuttaydı. Daha büyük yazı, daha büyük ekran veya yakın oturmak daha iyi olabilir.',
    '{0} words a minute': 'dakikada {0} sözcük', 'Use {0}%': '%{0} kullan', 'Use it and compare colours': 'Kullan ve renkleri karşılaştır', 'Test again': 'Yeniden dene',
    'If reading has become harder recently, see an eye doctor. Sudden changes need care right away.': 'Okumak son zamanlarda zorlaştıysa göz doktoruna gidin. Ani değişiklikler hemen muayene gerektirir.',
    'Which is easiest to read?': 'Hangisi en kolay okunuyor?', 'Keep the current colours': 'Şimdiki renkler kalsın', 'This is how your book will look.': 'Kitabınız böyle görünecek.'
  };
  const sentences = { tr: {
    long: ['Ablam mavi paltosunu arka kapının yanındaki sandalyede unuttu', 'Göl kenarına yürüyüp güneşte eski bankın üzerine oturduk', 'Fırıncı bütün sıcak ekmekleri sabah dokuzdan önce sattı', 'İki küçük köpek çocuğu karşılamak için yolun karşısına koştu',
      'Mektubu bir kutuya koydu ve yatağın altına sakladı', 'Tren geç kaldığı için bir saat çay içip sohbet ettik', 'Komşunun kızı her akşam yemekten sonra piyano çalıyor', 'Pazardan aldığı kitabın içinde eski bir harita buldu', 'Bahçe duvarı boyunca kırmızı ve beyaz güller diktiler',
      'Ev sessiz olunca çatıya düşen yağmuru duyabiliyorum', 'Çiftçi bize altı taze yumurta ve bir kavanoz bal verdi', 'Babam mutfak saatini onardı ama saat hâlâ geri kalıyor', 'Uzun elma ağacına yuva yapan gri bir kuş gördük', 'Lütfen lavabonun yanındaki raftan büyük yeşil kâseyi getir', 'Çocuklar kâğıttan bir gemi yapıp onu havuza bıraktılar'],
    short: ['Kedi güneşte uyudu', 'Öğlen çorba içtik', 'Şapkası eve kaldı', 'Yaşlı atı besledi', 'Çayı sütlü sever', 'Otobüs geç geldi'], sample: 'Mektubu bir kutuya koydu' } };
  let lang = 'en';
  const t = (s, ...a) => ((lang === 'tr' && tr[s]) || s).replace(/\{(\d)\}/g, (_, n) => a[n]);
  return { t, set: l => { lang = l === 'tr' ? 'tr' : 'en'; document.documentElement.lang = lang; for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t); }, get lang() { return lang; }, get sentences() { return sentences[lang]; }, has: s => s in tr };
})();
