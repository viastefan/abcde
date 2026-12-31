# Neue iPhone-Texte von Tester 01: (English, Polski, Русский, العربية, Shqip). Einspielen mit scripts/ios_l10n.py, add(TEXTE).
TEXTE = {
    # Anmelden
    'Wie heißt du?': ('What is your name?', 'Jak masz na imię?', 'Как тебя зовут?', 'ما اسمك؟', 'Si quhesh?'),
    'So sieht dich dein Team.': ('This is how your team sees you.', 'Tak zobaczy cię twój zespół.', 'Так тебя увидит команда.', 'هكذا يراك فريقك.', 'Kështu të sheh ekipi yt.'),
    'Adresse ändern': ('Change address', 'Zmień adres', 'Изменить адрес', 'تغيير العنوان', 'Ndrysho adresën'),
    'An diese Adresse kommt keine Mail an. Schau, ob sie richtig geschrieben ist.': (
        'No mail gets through to this address. Check whether it is spelled correctly.', 'Na ten adres nie dochodzą maile. Sprawdź, czy jest dobrze wpisany.',
        'На этот адрес письма не доходят. Проверь, правильно ли он написан.', 'لا تصل أي رسالة إلى هذا العنوان. تأكد من أنه مكتوب بشكل صحيح.', 'Në këtë adresë nuk mbërrin asnjë email. Shiko nëse është shkruar saktë.'),
    'Dieser Code stimmt nicht.': ('This code is not right.', 'Ten kod się nie zgadza.', 'Этот код неверный.', 'هذا الرمز غير صحيح.', 'Ky kod nuk është i saktë.'),
    'Noch ein Versuch.': ('One try left.', 'Została jedna próba.', 'Осталась одна попытка.', 'بقيت محاولة واحدة.', 'Edhe një provë.'),
    'Noch %d Versuche.': ('%d tries left.', 'Pozostałe próby: %d.', 'Осталось попыток: %d.', 'المحاولات المتبقية: %d.', 'Edhe %d prova.'),
    'Der Code galt fünf Minuten und ist abgelaufen. Hol dir einen neuen.': (
        'The code was valid for five minutes and has expired. Get a new one.', 'Kod był ważny pięć minut i wygasł. Pobierz nowy.',
        'Код действовал пять минут и истёк. Запроси новый.', 'كان الرمز صالحًا لخمس دقائق وانتهى. اطلب رمزًا جديدًا.', 'Kodi vlente pesë minuta dhe ka skaduar. Merr një të ri.'),
    'Dieser Code gilt nicht mehr. Hol dir einen neuen.': ('This code is no longer valid. Get a new one.', 'Ten kod już nie działa. Pobierz nowy.', 'Этот код больше не действует. Запроси новый.', 'هذا الرمز لم يعد صالحًا. اطلب رمزًا جديدًا.', 'Ky kod nuk vlen më. Merr një të ri.'),
    'Zu viele Versuche. Warte zehn Minuten, dann geht es mit einem neuen Code weiter.': (
        'Too many tries. Wait ten minutes, then carry on with a new code.', 'Za dużo prób. Poczekaj dziesięć minut i użyj nowego kodu.',
        'Слишком много попыток. Подожди десять минут и запроси новый код.', 'محاولات كثيرة جدًا. انتظر عشر دقائق ثم تابع برمز جديد.', 'Shumë prova. Prit dhjetë minuta, pastaj vazhdo me një kod të ri.'),
    'Das waren viele Codes in kurzer Zeit. Nimm den neuesten oder versuch es später noch einmal.': (
        'That was a lot of codes in a short time. Use the latest one or try again later.', 'To było dużo kodów w krótkim czasie. Użyj najnowszego albo spróbuj później.',
        'Слишком много кодов за короткое время. Возьми последний или попробуй позже.', 'طُلبت رموز كثيرة في وقت قصير. استخدم أحدث رمز أو حاول لاحقًا.', 'Ishin shumë kode në pak kohë. Përdor më të riun ose provo përsëri më vonë.'),
    'Diese Adresse stimmt nicht. Schau noch einmal drüber.': ('This address is not right. Take another look.', 'Ten adres jest niepoprawny. Sprawdź go jeszcze raz.', 'Этот адрес неверный. Проверь ещё раз.', 'هذا العنوان غير صحيح. راجعه مرة أخرى.', 'Kjo adresë nuk është e saktë. Shikoje edhe një herë.'),
    'Das ist der Code aus deiner Einladung. Zum Anmelden nimm den Code aus der Mail „Dein Anmelde-Code“.': (
        'This is the code from your invitation. To sign in, use the code from the mail “Dein Anmelde-Code”.', 'To kod z zaproszenia. Do logowania użyj kodu z maila „Dein Anmelde-Code”.',
        'Это код из приглашения. Для входа возьми код из письма «Dein Anmelde-Code».', 'هذا هو رمز الدعوة. لتسجيل الدخول استخدم الرمز من رسالة “Dein Anmelde-Code”.', 'Ky është kodi nga ftesa. Për t’u kyçur përdor kodin nga emaili “Dein Anmelde-Code”.'),
    # Wie arbeitest du?
    '%@ lädt dich ein.': ('%@ invites you.', '%@ cię zaprasza.', '%@ приглашает тебя.', '%@ يدعوك.', '%@ të fton.'),
    'Du bist eingeladen.': ('You are invited.', 'Masz zaproszenie.', 'Тебя пригласили.', 'لديك دعوة.', 'Je i ftuar.'),
    'Als Auftraggeber': ('As a client', 'Jako klient', 'Как заказчик', 'كعميل', 'Si klient'),
    'Er steht in deiner Einladung oder kommt von deiner Leitung.': ('It is in your invitation or comes from your manager.', 'Jest w zaproszeniu albo dostaniesz go od kierownictwa.', 'Он есть в приглашении, или его даст руководитель.', 'تجده في دعوتك أو تحصل عليه من مديرك.', 'E gjen në ftesë ose ta jep drejtuesi.'),
    'Deine Wahl ist noch nicht gespeichert.': ('Your choice is not saved yet.', 'Twój wybór nie jest jeszcze zapisany.', 'Твой выбор ещё не сохранён.', 'لم يُحفظ اختيارك بعد.', 'Zgjedhja jote nuk është ruajtur ende.'),
    # Antworten des Servers beim Beitreten und Gründen: der Wortlaut ist der Schlüssel (APIError.errorDescription übersetzt ihn).
    'Dieser Code gehört zu keiner Firma.': ('This code does not belong to any company.', 'Ten kod nie należy do żadnej firmy.', 'Этот код не принадлежит ни одной фирме.', 'هذا الرمز لا يخص أي شركة.', 'Ky kod nuk i përket asnjë firme.'),
    'Der Code stimmt nicht. Bitte prüfe die Ziffern in deiner Einladungs-Mail.': ('The code is not right. Please check the digits in your invitation mail.', 'Kod się nie zgadza. Sprawdź cyfry w mailu z zaproszeniem.', 'Код неверный. Проверь цифры в письме с приглашением.', 'الرمز غير صحيح. يرجى التحقق من الأرقام في رسالة الدعوة.', 'Kodi nuk është i saktë. Kontrollo shifrat në emailin e ftesës.'),
    'Der Code wurde zu oft eingegeben und gilt nicht mehr. Bitte deine Leitung, die Einladung noch einmal zu senden.': (
        'The code was entered too often and is no longer valid. Ask your manager to send the invitation again.', 'Kod wpisano zbyt wiele razy i już nie działa. Poproś kierownictwo o ponowne wysłanie zaproszenia.',
        'Код вводили слишком часто, он больше не действует. Попроси руководителя отправить приглашение ещё раз.', 'أُدخل الرمز مرات كثيرة ولم يعد صالحًا. اطلب من مديرك إرسال الدعوة مرة أخرى.', 'Kodi u shkrua shumë herë dhe nuk vlen më. Kërkoji drejtuesit ta dërgojë ftesën përsëri.'),
    'Zu viele Versuche. Bitte kurz warten.': ('Too many tries. Please wait a moment.', 'Za dużo prób. Poczekaj chwilę.', 'Слишком много попыток. Подожди немного.', 'محاولات كثيرة جدًا. يرجى الانتظار قليلًا.', 'Shumë prova. Prit pak.'),
    'Dein Zugang zu dieser Firma wurde beendet. Bitte deine Leitung um eine neue Einladung an deine E-Mail-Adresse.': (
        'Your access to this company has ended. Ask your manager for a new invitation to your email address.', 'Twój dostęp do tej firmy został zakończony. Poproś kierownictwo o nowe zaproszenie na twój adres e-mail.',
        'Твой доступ к этой фирме закрыт. Попроси руководителя прислать новое приглашение на твой адрес.', 'انتهى وصولك إلى هذه الشركة. اطلب من مديرك دعوة جديدة إلى بريدك الإلكتروني.', 'Qasja jote në këtë firmë ka përfunduar. Kërkoji drejtuesit një ftesë të re në adresën tënde.'),
    'Beitritt hat nicht geklappt.': ('Joining did not work.', 'Nie udało się dołączyć.', 'Не удалось присоединиться.', 'لم ينجح الانضمام.', 'Bashkimi nuk funksionoi.'),
    'Dieser Einladungslink ist unbekannt.': ('This invitation link is unknown.', 'Ten link z zaproszeniem jest nieznany.', 'Эта ссылка-приглашение неизвестна.', 'رابط الدعوة هذا غير معروف.', 'Kjo lidhje ftese nuk njihet.'),
    'Dieser Einladungslink ist abgelaufen.': ('This invitation link has expired.', 'Ten link z zaproszeniem wygasł.', 'Срок этой ссылки-приглашения истёк.', 'انتهت صلاحية رابط الدعوة هذا.', 'Kjo lidhje ftese ka skaduar.'),
    'Dieser Einladungslink wurde widerrufen.': ('This invitation link was withdrawn.', 'Ten link z zaproszeniem został wycofany.', 'Эту ссылку-приглашение отозвали.', 'أُلغي رابط الدعوة هذا.', 'Kjo lidhje ftese është tërhequr.'),
    'Diese Einladung gilt für eine andere E-Mail-Adresse. Melde dich mit der Adresse an, an die sie ging.': (
        'This invitation is for another email address. Sign in with the address it was sent to.', 'To zaproszenie jest dla innego adresu e-mail. Zaloguj się adresem, na który przyszło.',
        'Это приглашение для другого адреса. Войди с тем адресом, на который оно пришло.', 'هذه الدعوة لعنوان بريد آخر. سجّل الدخول بالعنوان الذي أُرسلت إليه.', 'Kjo ftesë është për një adresë tjetër. Kyçu me adresën ku u dërgua.'),
    'Diese Admin-Einladung wurde schon eingelöst.': ('This admin invitation has already been used.', 'To zaproszenie dla administratora zostało już użyte.', 'Это приглашение администратора уже использовано.', 'استُخدمت دعوة المسؤول هذه من قبل.', 'Kjo ftesë për administrator është përdorur tashmë.'),
    'Du führst schon eine eigene Firma und kannst nicht zusätzlich Admin einer anderen werden.': (
        'You already run your own company and cannot also become admin of another one.', 'Prowadzisz już własną firmę i nie możesz zostać administratorem innej.',
        'У тебя уже есть своя фирма, поэтому стать админом другой нельзя.', 'أنت تدير شركتك الخاصة ولا يمكنك أن تصبح مسؤولًا في شركة أخرى.', 'Ti drejton tashmë firmën tënde dhe nuk mund të bëhesh administrator i një tjetre.'),
    'Du hast schon eine eigene Firma. Wähle sie unter Arbeitgeber.': ('You already have your own company. Choose it under employer.', 'Masz już własną firmę. Wybierz ją w sekcji pracodawca.', 'У тебя уже есть своя фирма. Выбери её в разделе «Работодатель».', 'لديك شركة خاصة بالفعل. اخترها ضمن صاحب العمل.', 'Ke tashmë firmën tënde. Zgjidhe te punëdhënësi.'),
    'Deine Schicht läuft noch. Beende sie zuerst.': ('Your shift is still running. End it first.', 'Twoja zmiana jeszcze trwa. Najpierw ją zakończ.', 'Твоя смена ещё идёт. Сначала заверши её.', 'ورديتك ما زالت جارية. أنهها أولًا.', 'Turni yt është ende në punë. Përfundoje më parë.'),
    'Einladung nicht gefunden.': ('Invitation not found.', 'Nie znaleziono zaproszenia.', 'Приглашение не найдено.', 'لم يُعثر على الدعوة.', 'Ftesa nuk u gjet.'),
    'Diese Einladung ist zurückgezogen. Lade die Person neu ein.': ('This invitation was withdrawn. Invite the person again.', 'To zaproszenie zostało wycofane. Zaproś tę osobę ponownie.', 'Это приглашение отозвано. Пригласи человека заново.', 'سُحبت هذه الدعوة. ادعُ الشخص من جديد.', 'Kjo ftesë është tërhequr. Ftoje personin përsëri.'),
    'Die Einladung ist schon angenommen.': ('The invitation has already been accepted.', 'Zaproszenie zostało już przyjęte.', 'Приглашение уже принято.', 'قُبلت الدعوة بالفعل.', 'Ftesa është pranuar tashmë.'),
    'Diese Einladung wurde gerade mehrfach gesendet. Bitte später noch einmal.': ('This invitation was just sent several times. Please try again later.', 'To zaproszenie wysłano już kilka razy. Spróbuj później.', 'Это приглашение только что отправляли несколько раз. Попробуй позже.', 'أُرسلت هذه الدعوة عدة مرات للتو. حاول لاحقًا.', 'Kjo ftesë sapo u dërgua disa herë. Provo më vonë.'),
    'Admin-Zugang vergibt nur der Inhaber der Firma.': ('Only the owner of the company grants admin access.', 'Dostęp administratora nadaje tylko właściciel firmy.', 'Права администратора даёт только владелец фирмы.', 'صاحب الشركة وحده يمنح صلاحية المسؤول.', 'Vetëm pronari i firmës jep qasje administratori.'),
}
