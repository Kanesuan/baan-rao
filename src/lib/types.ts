import type { Priority } from './format';

export interface House { id: string; name: string; owner_id: string; require_approval: boolean; sms_rules: Record<string, boolean>; created_at: string }
export interface Member { house_id: string; user_id: string; role: 'owner' | 'member'; status: 'active' | 'pending'; display_name: string; sms_enabled: boolean; created_at: string }
export interface Expense { id: string; house_id: string; scope: 'house' | 'personal'; series_id: string; months: number | null; round_no: number | null; store: string | null; title: string; note: string | null; kind: 'general' | 'recurring' | 'installment'; category: string; amount: number; due_date: string; recur_day: number | null; priority: Priority; paid_by: string | null; created_by: string; created_at: string }
export interface Share { id: string; expense_id: string; house_id: string; user_id: string; amount: number; status: 'unpaid' | 'waiting' | 'paid'; slip_note: string | null; notified_at: string | null; confirmed_at: string | null }
export interface Installment { id: string; house_id: string; title: string; store: string | null; total: number; monthly: number; months: number; paid_months: number; pay_day: number; priority: Priority; created_at: string }
export interface InstallmentShare { installment_id: string; house_id: string; user_id: string; amount: number }
export type ItemModule = 'maint' | 'clean' | 'plan';
export interface Item { id: string; house_id: string; asset_id: string | null; module: ItemModule; title: string; location: string | null; task: string | null; frequency_days: number | null; last_done: string | null; next_due: string | null; cost: number | null; contact_name: string | null; contact_phone: string | null; assignee: string | null; priority: Priority; budget: number | null; saved: number | null; stage: string | null; notes: string | null; created_at: string }
export interface ItemLog { id: string; item_id: string; house_id: string; done_on: string; note: string | null; cost: number | null }
export interface Shopping { id: string; house_id: string; name: string; room: string | null; price: number | null; done: boolean }
export interface Pet { id: string; house_id: string; name: string; species: string | null; breed: string | null; birth_year: number | null; weight_kg: number | null; vet: string | null; vet_phone: string | null; notes: string | null }
export interface PetRecord { id: string; pet_id: string; house_id: string; visit_date: string; symptom: string; treatment: string | null; place: string | null; doctor: string | null; cost: number | null; follow_up: string | null; follow_up_date: string | null; status: 'following' | 'done' }
export interface Asset { id: string; house_id: string; name: string; category: string | null; brand: string | null; model: string | null; price: number | null; bought_on: string | null; warranty_until: string | null; room: string | null; notes: string | null }
export interface CfItem { id: string; user_id: string; kind: 'income' | 'fixed' | 'oneoff'; name: string; amount: number; month: string | null; pay_day: number | null; note: string | null }
export interface CfBudget { id: string; user_id: string; name: string; limit_amount: number; spent: number }
export interface CfGoal { id: string; user_id: string; name: string; target: number; have: number; by_text: string | null }
export interface Loan { id: string; house_id: string; created_by: string; kind: 'loan' | 'split'; group_id: string | null; title: string; lender_id: string | null; lender_name: string | null; borrower_id: string | null; borrower_name: string | null; amount: number; lent_on: string; due_on: string | null; note: string | null; closed: boolean; created_at: string }
export interface LoanPayment { id: string; loan_id: string; house_id: string; created_by: string; amount: number; paid_on: string; note: string | null; status: 'waiting' | 'confirmed'; created_at: string }
