# Mails fra Kogebog (Supabase Auth)

Sættes ind i Supabase: **Authentication → Emails → Templates** (emne i «Subject», HTML i «Message body»).
Alle mails bruger en kode (`{{ .Token }}`), ikke et link (plan, valg 2). Koden står i emnet, så den kan ses i mailens besked på telefonen.
Ingen navne, billeder eller reklame i mailene (Supabase' råd mod spam). Ændr dem sjældent og helst samlet.

## 1. Confirm sign up (bekræft tilmelding)
Emne: `Din kode til Kogebog: {{ .Token }}`
```html
<h2>Velkommen til Kogebog</h2>
<p>Skriv koden i Kogebog, så vi ved, at mailen er din:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Koden virker i 10 minutter.</p>
<p>Har du ikke bedt om en konto? Så kan du se bort fra mailen. Kontoen kan ikke bruges uden koden.</p>
```

## 2. Magic link (kode til login)
Emne: `Din kode til Kogebog: {{ .Token }}`
```html
<h2>Log ind i Kogebog</h2>
<p>Skriv koden i Kogebog for at logge ind:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Koden virker i 10 minutter og kun én gang.</p>
<p>Har du ikke bedt om en kode? Så kan du se bort fra mailen. Ingen kan logge ind uden koden.</p>
```

## 3. Reset password (ny adgangskode)
Emne: `Kode til ny adgangskode: {{ .Token }}`
```html
<h2>Ny adgangskode</h2>
<p>Skriv koden i Kogebog. Så kan du vælge en ny adgangskode:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Koden virker i 10 minutter.</p>
<p>Har du ikke bedt om det? Så kan du se bort fra mailen. Din adgangskode er ikke ændret.</p>
```

## 4. Change email address (ny mail)
Emne: `Bekræft din nye mail: {{ .Token }}`
```html
<h2>Bekræft din nye mail</h2>
<p>Du vil bruge {{ .NewEmail }} i Kogebog. Skriv koden i Kogebog for at bekræfte det:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Har du ikke bedt om det? Så kan du se bort fra mailen. Intet er ændret.</p>
```

## 5. Invite user (invitation)
Emne: `Du er inviteret til Kogebog`
```html
<h2>Du er inviteret til Kogebog</h2>
<p>Åbn Kogebog, og log ind med koden på denne mail:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Kender du ikke den, der har inviteret dig? Så kan du se bort fra mailen.</p>
```

## 6. Reauthentication (bekræft, at det er dig)
Emne: `Bekræft, at det er dig: {{ .Token }}`
```html
<h2>Bekræft, at det er dig</h2>
<p>Skriv koden i Kogebog for at fortsætte:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Har du ikke bedt om det? Så kan du se bort fra mailen.</p>
```

## Sikkerhedsbeskeder (slå til under «Security notifications»)

### Password changed
Emne: `Din adgangskode er ændret`
```html
<h2>Din adgangskode er ændret</h2>
<p>Adgangskoden til din konto i Kogebog er lige blevet ændret.</p>
<p>Var det ikke dig? Så vælg en ny adgangskode i Kogebog med det samme, og skriv til Rasmusrefslund@outlook.dk.</p>
```

### Email address changed
Emne: `Din mail i Kogebog er ændret`
```html
<h2>Din mail er ændret</h2>
<p>Din konto i Kogebog bruger nu {{ .Email }} i stedet for {{ .OldEmail }}.</p>
<p>Var det ikke dig? Så skriv til Rasmusrefslund@outlook.dk med det samme.</p>
```

### Sign-in method linked
Emne: `Ny måde at logge ind på`
```html
<h2>Ny måde at logge ind på</h2>
<p>Du kan nu logge ind i Kogebog med {{ .Provider }}.</p>
<p>Var det ikke dig? Så skriv til Rasmusrefslund@outlook.dk med det samme.</p>
```

### Sign-in method removed
Emne: `En måde at logge ind på er fjernet`
```html
<h2>En måde at logge ind på er fjernet</h2>
<p>Du kan ikke længere logge ind i Kogebog med {{ .Provider }}.</p>
<p>Var det ikke dig? Så skriv til Rasmusrefslund@outlook.dk med det samme.</p>
```
