-- Run this ONCE in Supabase SQL Editor to add 20 credits
-- to every wallet that already exists. Do not run it again unless
-- you intentionally want to add another 20 credits.
UPDATE public.aidyvlo_credit_wallets
SET balance = balance + 20;
