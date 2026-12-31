# Neue Texte von Tester 08 (Chat, Nachrichten, Ansagen, Formulare, Unfall). Reihenfolge: en, pl, ru, ar, sq.
# Hinweis für den Leiter: ios/project.yml hat neu NSPhotoLibraryAddUsageDescription („Bild sichern" im Teilen-Fenster).
# Die Übersetzungen dafür gehören in InfoPlist.strings, siehe INFOPLIST unten.
TEXTE = {
    '%d Zeichen zu viel': ('%d characters too many', 'Za dużo znaków: %d', 'Лишних символов: %d', 'أحرف زائدة: %d', '%d shenja më shumë'),
    'Als ungelesen markieren': ('Mark as unread', 'Oznacz jako nieprzeczytane', 'Отметить как непрочитанное', 'وضع علامة كغير مقروء', 'Shëno si të palexuar'),
    'Ansage': ('Announcement', 'Ogłoszenie', 'Объявление', 'إعلان', 'Njoftim'),
    'Archiv ist leer': ('Archive is empty', 'Archiwum jest puste', 'Архив пуст', 'الأرشيف فارغ', 'Arkivi është bosh'),
    'Bist du schon da?': ('Are you there yet?', 'Jesteś już na miejscu?', 'Ты уже на месте?', 'هل وصلت؟', 'A ke arritur?'),
    'Bitte ruf mich an.': ('Please call me.', 'Zadzwoń do mnie, proszę.', 'Позвони мне, пожалуйста.', 'اتصل بي من فضلك.', 'Të lutem më telefono.'),
    'Danke für deine Arbeit!': ('Thank you for your work!', 'Dziękuję za twoją pracę!', 'Спасибо за твою работу!', 'شكرًا على عملك!', 'Faleminderit për punën tënde!'),
    'Danke für eure Arbeit!': ('Thank you all for your work!', 'Dziękuję wam za pracę!', 'Спасибо вам за работу!', 'شكرًا لكم على عملكم!', 'Faleminderit për punën tuaj!'),
    'Foto %d': ('Photo %d', 'Zdjęcie %d', 'Фото %d', 'صورة %d', 'Foto %d'),
    'Fotos noch einmal laden': ('Load photos again', 'Wczytaj zdjęcia ponownie', 'Загрузить фото снова', 'تحميل الصور مرة أخرى', 'Ngarko fotot përsëri'),
    'Gelesene archivieren': ('Archive read messages', 'Archiwizuj przeczytane', 'Архивировать прочитанные', 'أرشفة المقروءة', 'Arkivo të lexuarat'),
    'Guten Tag!': ('Hello!', 'Dzień dobry!', 'Добрый день!', 'مرحبًا!', 'Mirëdita!'),
    'Ich: %@': ('Me: %@', 'Ja: %@', 'Я: %@', 'أنا: %@', 'Unë: %@'),
    'Krank gemeldet. Gute Besserung.': ('Reported sick. Get well soon.', 'Choroba zgłoszona. Wracaj do zdrowia.', 'Болезнь отмечена. Выздоравливай.', 'تم الإبلاغ عن المرض. نتمنى لك الشفاء.', 'Sëmundja u raportua. Shërim të shpejtë.'),
    'Krank melden?': ('Report sick?', 'Zgłosić chorobę?', 'Сообщить о болезни?', 'الإبلاغ عن المرض؟', 'Të raportohet sëmundja?'),
    'Noch einmal laden': ('Load again', 'Wczytaj ponownie', 'Загрузить снова', 'تحميل مرة أخرى', 'Ngarko përsëri'),
    'Vorlage löschen': ('Delete template', 'Usuń szablon', 'Удалить шаблон', 'حذف النموذج', 'Fshi shabllonin'),
    'Wann kommt ihr das nächste Mal?': ('When are you coming next?', 'Kiedy przyjdziecie następnym razem?', 'Когда вы придёте в следующий раз?', 'متى تأتون في المرة القادمة؟', 'Kur vini herën tjetër?'),
    'Was damit eingereicht wurde, bleibt stehen.': ('What was submitted with it stays.', 'To, co już przesłano, pozostanie.', 'Всё, что уже отправлено, останется.', 'ما تم إرساله به يبقى محفوظًا.', 'Ajo që është dërguar me të mbetet.'),
    'Wer liest mit?': ('Who can read this?', 'Kto to czyta?', 'Кто это читает?', 'من يقرأ هنا؟', 'Kush e lexon këtë?'),
    'Zeigt, wer mitliest': ('Shows who can read this', 'Pokazuje, kto to czyta', 'Показывает, кто это читает', 'يعرض من يقرأ هنا', 'Tregon kush e lexon këtë'),
    'Zurück in den Eingang': ('Back to inbox', 'Z powrotem do skrzynki', 'Вернуть во входящие', 'إعادة إلى البريد الوارد', 'Kthe te hyrja'),
    'Zurück zu den Nachrichten': ('Back to messages', 'Wróć do wiadomości', 'Назад к сообщениям', 'العودة إلى الرسائل', 'Kthehu te mesazhet'),
    '„%@“ löschen?': ('Delete “%@”?', 'Usunąć „%@”?', 'Удалить «%@»?', 'حذف "%@"؟', 'Të fshihet “%@”?'),
}

# Für die Datei InfoPlist.strings je Sprache, Schlüssel NSPhotoLibraryAddUsageDescription.
INFOPLIST = {
    'de': 'Stundello legt ein Bild nur dann in deinen Fotos ab, wenn du „Bild sichern“ antippst.',
    'en': 'Stundello only saves a picture to your photos when you tap “Save Image”.',
    'pl': 'Stundello zapisuje obraz w twoich zdjęciach tylko wtedy, gdy wybierzesz „Zachowaj obraz”.',
    'ru': 'Stundello сохраняет изображение в твои фото, только когда ты нажимаешь «Сохранить изображение».',
    'ar': 'يحفظ Stundello الصورة في صورك فقط عندما تضغط على «حفظ الصورة».',
    'sq': 'Stundello ruan një foto te fotot e tua vetëm kur prek “Ruaj imazhin”.',
}
