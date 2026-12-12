# Pehli baar chalane ke liye (khaali system)

System bilkul khaali milta hai — koi BOQ, koi master, koi bill nahi. Sab aap khud banayenge.

## 1. Taiyari

    npm install
    cp .env.example .env        # DATABASE_URL apne Postgres ka daalein
    npm run db:migrate
    npm run db:generate

## 2. Shuruaat — yahi chalana hai

    npm run db:seed:bare

**Ye kuch bhi nahi mitata.** Naya database khaali hota hai, isme sirf itna daalta hai jo system chalane ke liye zaroori hai:

- **98 permission + 9 role** — inke bina koi login karke kuch nahi kar sakta
- **29 ledger account (chart of accounts)** — double-entry posting engine inhi code par chalta hai (1100 Debtors, 1330 Security Deposit, 6100 Statutory Levies, waghairah). Ye na ho to koi bill post nahi hoga
- **1 admin user** — login ke liye. `.env` me `ADMIN_EMAIL` / `ADMIN_PASSWORD` se badlein
- **Khaali business profile** — Accounts → Settings me bharna hai

Aur **ye kuch nahi daalta**: koi drop-down master value nahi, koi deduction rule nahi, koi bank/cash account nahi, koi scheme, BOQ, contractor, bill nahi.

Agar shuruaati master values *chahiye* hon (Unit, State, Deduction Head waghairah bhari hui, deduction % ke saath), to iske bajaye `npm run db:seed` chalayein.

Dono seed command dobara chalane par surakshit hain — pehle se initialise database par kuch nahi todtin.

## 3. Pehla login

    npm run dev

`http://localhost:3000` → admin@opgcpl.in / Admin@12345 (ya jo `.env` me set kiya).
Pehle login par password badalna zaroori hai.

## 4. Entry ka sahi order

Ulta order me chalenge to dropdown khaali milenge. Yahi kram rakhein:

1. **Accounts → Settings** — business profile (naam, GSTIN, PAN, state, address). Bill print isi se banta hai
2. **Admin → Drop-down Masters** — jo list chahiye uski values daalein. Kam se kam: Unit, Work Category, Expense Category, Payment Mode, State, Bill Category, Deduction Head
3. **Admin → Schemes** — project / scheme
4. **Admin → Contractors** — sub-contractor master
5. **Accounts → Chart of Accounts / Banks** — bank aur cash account
6. **Measurement → BOQ** — scheme ke items: code, description, unit, quantity, rate
7. **Admin → Users** — baaki log, role ke saath
8. **Dhandera → Tariff** — tabhi, jab water billing use karni hai
9. **Accounts → Department Bills → Deduction Rules** — head, percent, base (GROSS ya WORK), state-wise

Iske baad normal kaam shuru: Measurement entry → approve → RA bill → department bill → receipt.

## 5. Sab mitane wali command (dhyan se)

`npm run db:reset` aur `npm run db:reset:bare` **poora database mita deti hain**.

Inki zaroorat sirf tab hai jab testing ke beech me dobara zero se shuru karna ho.

Surakshaa: agar database me kaam pad chuka hai (scheme, BOQ, measurement, bill ya ledger entry), to ye command **mana kar degi** aur kuch nahi mitayegi. Tab bhi mitana ho to khud `--yes` lagana padega:

    npx tsx prisma/reset.ts --bare --yes

Is tarah galti se tumhari entry nahi udegi.

## 6. Yaad rakhne ki baat

- Dropdown me value nahi dikh rahi? Admin → Drop-down Masters me wo list khaali hai. Pehle value add karein
- Master khaali hone par form submit reject hoga — yeh jaan-boojh kar hai, taaki galat value na jaaye
- Approve hone ke baad entry edit nahi hoti, sirf reversal hoti hai
- `npm run db:seed:demo` **kabhi live database par na chalayein** — wo demo/training data daalta hai
