/**
 * Current State of Singapore (2026)
 * Government, developments, social issues, and current affairs
 */

export const SingaporeCurrentState = {
    government: {
        president: 'Tharman Shanmugaratnam',
        prime_minister: 'Lawrence Wong',
        deputy_pm: 'Gan Kim Yong',
        ruling_party: 'PAP (People\'s Action Party)',
        parliament_seats: 93,
        last_election: 2025,
        next_election: 2030
    },
    
    demographics: {
        // v4.251 PIB 2026 official table (Jun 2026, published 25 Sep 2026):
        // residents 4,231.5k = citizens 3,684.9k + PRs 546.6k;
        // non-residents 1,977.0k; total 6,208.5k (+1.6% y/y).
        // The worker/talent fields are rounded components, not an
        // exhaustive NR split (NR also includes dependants/students).
        population: 6208500,
        residents: 4231500,
        citizens: 3684900,
        permanent_residents: 546600,
        non_residents: 1977000,
        foreign_workers: 1680000,
        foreign_talent: 300000,
        median_age: 43.6, // resident median age (PIB 2026)
        citizen_median_age: 44.1, // PIB 2026 citizen median age
        citizens_65_plus: 0.214, // PIB 2026: 21.4% of citizens aged 65 and above
        life_expectancy: 84,
        birth_rate: 0.87, // resident TFR 2025 (DOS; 2026 TFR not yet published)
        ethnic_composition: {
            chinese: 0.739,
            malay: 0.135,
            indian: 0.09,
            others: 0.036
        }
    },
    
    economy: {
        gdp: 790000000000, // SGD nominal 2025 (DOS via research, v4.227; was stale 500B)
        gdp_growth: 5.0, // v4.235 real GDP growth 2025 (MTI final est. Feb 2026; advance was 4.8%)
        unemployment: 2.0, // v4.240 overall annual avg 2025 (MOM); resident 2.8, citizen 3.0
        unemployment_resident: 2.8,
        unemployment_pmet: 2.7, // v4.258 2026 advance: broadly steady
        unemployment_non_pmet: 3.5, // v4.258 2026 advance: up from 2.8%, back to 2023-24 levels
        labour_market_3q_2026: { // v4.263 MOM Labour Market Advance Release, 30 Oct 2026
            employment_growth_3q: 27700, // total employment grew by 27,700 in 3Q 2026
            unemployment_overall_sep: 2.0, // unchanged in Sep 2026
            unemployment_resident_sep: 3.0, // from 2.9% in Aug 2026
            unemployment_citizen_sep: 3.1, // from 3.0% in Aug 2026
            retrenchments_3q: 4800, // from 4,620 in 2Q 2026
            retrenchments_2q: 4620,
            employment_growth_2q2026: 11400, // v4.279 MOM: total employment +11,400 in 2Q26 (3Q25: +25,100) comparatives
            retrenchment_incidence_per_1000: 2.0 // unchanged; business reorganisation main driver
        },
        gdp_q3_2026_yoy: 6.1, // v4.264 METI Economic Survey 3Q26 (24 Nov 2026): +6.1% y/y, easing from +6.4% in 2Q
        gdp_3q_2026_qq_sa: 1.5, // q/q seasonally-adjusted
        gdp_first_3q_2026_yoy: 6.2, // Jan-Sep 2026 growth
        gdp_forecast_2026: 'around +6.0% (METI upgraded from +4.5 to +5.5%, Nov 2026)',
        gdp_forecast_2027: '+2.5 to +4.5% (METI)',
        nodx_3q_2026_yoy: 45.8, // v4.264 Enterprise SG 3Q26 trade review: NODX +45.8% y/y after +27.4% in 2Q
        nodx_electronics_3q_yoy: 117.0, // electronic NODX surged +117.0% in 3Q26 on AI demand
        nodx_forecast_2026: '+30.0% to +32.0% (Enterprise SG, Nov 2026)',
        nodx_forecast_2027: '+5.0% to +7.0%',
        retail_oct_2026_yoy: 1.5, // v4.264 DOS Retail Sales Oct 2026 (7 Dec 2026): +1.5% y/y, ex-motor +2.1%
        retail_ex_motor_oct_2026_yoy: 2.1,
        fnb_services_oct_2026_yoy: 0.8, // food & beverage services sales Oct 2026 (DOS)
        petrol_station_sales_oct_2026_yoy: 20.8, // petrol service stations +20.8% y/y on higher petrol prices (DOS)
        cpi_oct_2026_yoy: 1.9, // v4.265 CPI-All Items Oct 2026 +1.9% y/y (from +2.2% Sep), -0.3% m/m (DOS/MAS, 23 Nov 2026)
        cpi_nov_2026_yoy: 2.3, // DOS CPI-All Items Nov 2026 +2.3% y/y (probe 31 Dec 2026)
        mas_core_oct_2026_yoy: 1.5, // MAS Core Inflation Oct 2026 +1.5% y/y, eased from +2.0% in Sep
        mas_core_forecast_2026_avg: '1.5-2.0% (MAS, Oct 2026 statement)',
        nodx_oct_2026_yoy: 79.8, // v4.265 Enterprise SG monthly Oct 2026 (17 Nov): NODX +79.8% y/y, extending +68.3% in Sep
        nodx_electronics_oct_2026_yoy: 73.9, // electronic NODX +73.9% in Oct (Sep: +107.6%) on AI demand
        nodx_nonelectronics_oct_2026_yoy: 81.9, // non-electronic NODX +81.9% in Oct (Sep: +54.1%)
        nodx_jan_oct_2026_yoy: 33.6, // NODX Jan-Oct 2026 +33.6% y/y
        norx_oct_2026_yoy: 48.1, // non-oil re-exports +48.1% in Oct 2026
        nodx_nov_2026_yoy: 11.6, // v4.267 Enterprise SG monthly Nov 2026 (17 Dec): NODX +11.6% y/y vs 7.0% consensus, easing from Oct +79.8%
        nodx_electronics_nov_2026_yoy: 13.1, // electronics +13.1% in Nov (ICs, PCs, PCBs robust)
        nodx_nonelectronics_nov_2026_yoy: 11.1, // non-electronics +11.1% in Nov, pharma shipments surged on timing
        gdp_sectors_3q2026_yoy: { // v4.268 MTI Economic Survey 3Q26 full report: real value-added growth y/y
            wholesale_trade: 14.5,
            construction: 9.5, // faster than +6.5% in 2Q26
            manufacturing: 8.5, // moderating from +13.2% in 2Q26
            infocomm: 6.2,
            real_estate: 4.7
        },
        cpi_components_oct2026_yoy: { // v4.268 DOS/MAS CPI Oct 2026 component inflation y/y (Sep in comment)
            private_transport: 6.7, // Sep +7.1%; more gradual car price increases
            food: 2.3, // Sep +2.4%
            accommodation: 0.9, // Sep +0.9%; unchanged
            services: 1.1, // Sep +1.7%
            retail_other_goods: 1.6 // Sep +1.2%
        },
        ip_oct_2026_yoy: 6.1, // v4.269 industrial production Oct 2026 +6.1% y/y (EDB data; Sep +5.0%)
        employment_3q2026_by_sector: { // v4.269 MTI Economic Survey 3Q26: total employment +27,700 in 3Q26
            total: 27700,
            construction: 12700,
            services: 12500,
            manufacturing: 6700,
            other_services: 10700,
            transport_storage: 2000,
            admin_support: 1500,
            finance_insurance: 400
        },
        productivity_3q2026: { // v4.269 MTI: value-added per actual hour worked and unit labour cost, y/y
            va_per_hour_wholesale_yoy: 19.1,
            va_per_hour_infocomm_yoy: 8.0,
            ulc_overall_yoy: -1.1, // extending -0.9% in 2Q26
            ulc_wholesale_yoy: -9.4,
            ulc_retail_yoy: 7.0
        },
        mas_core_forecast_2027_avg: '1.5-2.5% (MAS Oct 2026 statement; core picks up in Q1 2027, eases from mid-2027)',
        mas_policy_oct2026: 'maintained prevailing rate of appreciation of S$NEER band, no change to width/centre (MAS MPS, 14 Oct 2026; July review had raised appreciation very slightly)',
        wholesale_trade_3q2026: { // v4.272 DOS Wholesale Trade Series 3Q 2026 (published 20 Nov 2026; new series from May 2026)
            domestic_yoy_pct: 19.5, domestic_ex_petroleum_yoy_pct: 21.3,
            foreign_yoy_pct: 38.2, foreign_ex_petroleum_yoy_pct: 32.3,
            foreign_electronics_components_yoy_pct: 67.5, // v4.288 DOS WTS 3Q26: foreign sales of electronic components
            foreign_telecom_computers_yoy_pct: 58.5, // computer hardware and accessories
            foreign_metals_timber_construction_yoy_pct: -1.4,
            domestic_chemicals_yoy_pct: 90.3, // v4.291 domestic sales of chemicals & chemical products (petrochemical prices)
            domestic_ship_chandlers_yoy_pct: 45.7, // bunker fuel prices
            domestic_metals_yoy_pct: -29.6
        },
        fdi_2024: { // v4.294 DOS Foreign Direct Investment in Singapore 2024 (stock) + Flows 2024
            stock_sgd_b: 3130, stock_yoy_pct: 9.5, // end-2024, from S$2,859B at end-2023
            inflows_sgd_b: 192, inflows_yoy_pct: 5.6,
            top_region_stock: 'North America S$875B (27.9% of stock)',
            finance_share_stock_pct: 65.5,
            finance_share_inflows_pct: 60.4,
            top5_industries_inflows_share_pct: 99.1, // v4.295 DOS FDI Flows 2024: Finance, Professional/Admin, Wholesale&Retail, Manufacturing, ICT
            regions_stock_sgd_b: { north_america: 875, europe: 791, south_central_america_caribbean: 716, asia: 678 } // v4.297 DOS FDI stock by region, end-2024
        },
        demand_3q2026_yoy: { // v4.273 MTI Economic Survey 3Q26: expenditure-side growth, year-on-year
            external_demand: 14.7, // strengthening from +13.6% in 2Q26
            domestic_demand_total: 2.7, // slowing from +9.4% in 2Q26
            private_consumption: 2.0,
            public_consumption: -4.7,
            gfcf: 6.5, // gross fixed capital formation, easing from +8.3% in 2Q26
            services_trade: 14.6, // total services trade (nominal), from +12.1% in 2Q26
            merchandise_trade: 44.4 // total merchandise trade value (Enterprise SG 3Q26 review)
        },
        services_trade_3q2026_detail: { // v4.274 MTI Economic Survey 3Q26: services trade and balance of payments
            exports_yoy_pct: 14.9, // from +12.7% in 2Q26; led by transport, other business and financial services exports
            imports_yoy_pct: 14.2, // from +11.6% in 2Q26
            bop_surplus_sgd_b: 8.0, // overall balance of payments surplus in 3Q26 (2Q: $9.0B)
            current_account_surplus_sgd_b: 16.6 // widened in 3Q26 on lower travel net payments
        },
        business_receipts_3q2026: { // v4.275 DOS Quarterly Business Receipts for Services Industries, 3Q 2026
            services_yoy_pct: 33.8, // excl. accommodation, finance & insurance, real estate developers
            services_ex_wholesale_yoy_pct: 23.5,
            services_qoq_nsa_pct: 9.3,
            wholesale_yoy_pct: 36.1, // telecom & computers, electronic components for AI applications
            transport_storage_yoy_pct: 41.9, // all segments grew; driven by water transport
            infocomm_yoy_pct: 25.4 // all segments grew: social networking, online marketplaces, software developers
        },
        financial_stability_2026: { // v4.276 MAS Financial Stability Review 2026 (data as of 30 Jun 2026; MAS PDF bot-walled, via compilation)
            household_debt_to_income: 1.08, // vs 1.04x in Q2 2025
            household_debt_to_income_q2_2025: 1.04,
            household_liabilities_yoy_pct: 8.3, // Q2 2026
            housing_loan_npl_pct: 0.2 // 10-year average 0.35%
        },
        ppi_manufactured_yoy_pct: { // v4.278 DOS Producer Price Index (manufactured products), via SBR/DOS release reporting
            oct_2026: 48.9, sep_2026: 47.5, aug_2026: 40.1
        },
        ppi_components_oct2026_yoy_pct: { // v4.320 DOS SMPPI components Oct 2026 (via SBR reporting)
            oil_prices: 58.8, non_oil: 47.3, domestic_oil_supply: 88.5,
            petroleum_related: 90.2, gas: 62.4,
            machinery_transport_equipment: 56.6, electrical_machinery_parts: 84.5,
            chemicals: 20.7, food_live_animals: -2.5
        },
        cpi_income_groups_1h2026: { // v4.285 DOS CPI by Household Income Group, 1H 2026 (2024 base year)
            overall_yoy_pct: 1.7, // vs +0.9% in 2H 2025
            lowest20_yoy_pct: 1.2, middle60_yoy_pct: 1.8, highest20_yoy_pct: 1.6,
            ex_imputed_rentals: { lowest20: 1.5, middle60: 2.2, highest20: 2.0 },
            main_upward_contributors: 'Food, Motor Cars, Health Insurance, Accommodation and Petrol', // v4.291 DOS 1H26
            basket_weights_per_10000: { food: { lowest20: 2262, middle60: 2177, highest20: 1742 }, housing_utilities: { lowest20: 3256, middle60: 2835, highest20: 2987 } }, // v4.295 DOS Annex 1 (2024 base)
            transport_weights_per_10000: { lowest20: 875, middle60: 1206, highest20: 1642 }, // v4.298 DOS Annex 1
            health_weights_per_10000: { lowest20: 1169, middle60: 1080, highest20: 807 }, // v4.301 DOS Annex 1
            ict_weights_per_10000: { lowest20: 455, middle60: 410, highest20: 310 }, // v4.301 DOS Annex 1
            recreation_weights_per_10000: { lowest20: 380, middle60: 571, highest20: 723 }, // v4.302 DOS Annex 1
            education_weights_per_10000: { lowest20: 517, middle60: 580, highest20: 607 }, // v4.302 DOS Annex 1
            misc_weights_per_10000: { lowest20: 395, middle60: 456, highest20: 417 }, // v4.302 DOS Annex 1
            ex_imputed_rentals_weight_per_10000: { general: 7862, lowest20: 7556, middle60: 7900, highest20: 7925 }, // v4.322 DOS Annex 1
            division_yoy_2h2025_pct: { // v4.303 DOS income-group CPI by division, 2H25 y/y (comparative block)
                overall: { lowest20: 0.4, middle60: 0.9, highest20: 1.2 },
                transport: { lowest20: 2.6, middle60: 2.7, highest20: 3.6 },
                health: { lowest20: 1.5, middle60: 3.2, highest20: 4.4 },
                food: { lowest20: 1.2, middle60: 1.2, highest20: 1.1 }, // v4.304 DOS Annex % table 2H25
                ict: { lowest20: -2.1, middle60: -2.3, highest20: -2.2 },
                education: { lowest20: -2.3, middle60: 0.8, highest20: 2.0 },
                clothing: { lowest20: -0.5, middle60: -0.5, highest20: -0.8 }, // v4.305 DOS Annex % table 2H25
                housing: { lowest20: 0.3, middle60: 0.3, highest20: 0.2 },
                durables: { lowest20: -0.2, middle60: -0.4, highest20: -0.3 },
                recreation: { lowest20: -1.1, middle60: -0.8, highest20: -0.9 },
                misc: { lowest20: -1.3, middle60: -0.1, highest20: 0.2 }
            },
            transport_inflation_1h2026_pct: { lowest20: 5.9, middle60: 6.1, highest20: 4.6 }, // v4.298 DOS income-group CPI by division, 1H26 y/y
            division_yoy_1h2026_pct: { // v4.299 DOS income-group CPI by division, 1H26 y/y
                food: { lowest20: 1.8, middle60: 1.7, highest20: 1.6 },
                health: { lowest20: 1.7, middle60: 3.8, highest20: 4.4 },
                education: { lowest20: -3.6, middle60: -0.5, highest20: -0.8 },
                clothing: { lowest20: -0.8, middle60: 0.1, highest20: 0.1 }, // v4.306 DOS Annex % table 1H26
                housing: { lowest20: 0.6, middle60: 0.5, highest20: 0.4 },
                durables: { lowest20: 0.6, middle60: 0.6, highest20: 0.9 },
                recreation: { lowest20: 1.3, middle60: 1.3, highest20: 1.3 },
                misc: { lowest20: 1.4, middle60: 1.5, highest20: 1.1 },
                clothing: { lowest20: -0.8, middle60: 0.1, highest20: 0.1 }, // v4.300 DOS Annex % table 1H26
                housing: { lowest20: 0.6, middle60: 0.5, highest20: 0.4 },
                durables: { lowest20: 0.6, middle60: 0.6, highest20: 0.9 },
                ict: { lowest20: -1.6, middle60: -1.5, highest20: -1.4 },
                recreation: { lowest20: 1.3, middle60: 1.3, highest20: 1.3 }
            }
        },
        edb_expectations_4q2026: { // v4.283 EDB Business Expectations survey (Sep-Oct 2026, 397 firms): manufacturing outlook
            outlook_net_balance_pct: 24, // Oct 2026-Mar 2027; 29% upbeat vs 5% pessimistic (prev survey +12%)
            outlook_up_pct: 29, outlook_down_pct: 5,
            hiring_net_balance_pct: 14 // net share expecting to hire more in 4Q26 vs 3Q26
        },
        services_trade_2024: { // v4.286 DOS Singapore's International Trade in Services 2024 (annual)
            total_sgd_b: 1021.4, total_yoy_pct: 13.0,
            exports_sgd_b: 533.7, exports_yoy_pct: 13.2, // from S$471.3B in 2023
            top_export_market: 'EU-27 S$69.3B (-1.9% y/y), ahead of USA S$63.5B (+24.3%) and Japan S$48.3B (+10.7%)',
            imports_sgd_b: 487.6, imports_yoy_pct: 12.7, // v4.296 DOS TIS 2024: imports up from S$432.6B in 2023
            top_import_source: 'USA S$121.6B (+13.7% y/y)',
            imports_by_market_2024_sgd_b: { eu27: 47.4, mainland_china: 38.0, hong_kong: 23.5, asean: 20.5 } // v4.297 DOS TIS 2024
        },
        services_trade_by_enterprise_2024: { // v4.289 DOS Services Trade by Enterprise Characteristics 2024
            transport_storage_sgd_b: 285.8, transport_storage_yoy_pct: 20.1,
            ict_sgd_b: 198.7, professional_sgd_b: 65.1,
            sme_yoy_pct: 7.5, non_sme_yoy_pct: 17.6,
            foreign_share_transport_pct: 89.1, // foreign enterprises' share of transport services trade (S$336.7B)
            sme_exports_yoy_pct: 9.9, non_sme_exports_yoy_pct: 17.0, // v4.293 DOS STEC 2024 growth table
            local_exports_yoy_pct: 15.5, foreign_exports_yoy_pct: 17.8,
            sme_imports_yoy_pct: 5.2, non_sme_imports_yoy_pct: 18.3
        },
        total_trade_oct2026_yoy_pct: { merchandise: 50.7, exports: 55.8, imports: 44.9 }, // v4.289 Enterprise SG monthly Oct 2026
        labour_force_2026: { // v4.274 MOM Labour Force in Singapore Advance Release 2026 (CLFS; full report end-Jan 2027)
            resident_lfpr_pct: 67.8, // residents aged 15+, down from 67.9% in 2025 on population ageing
            resident_lfpr_2025_pct: 67.9,
            super_aged_society: true, // Singapore officially became a super-aged society in 2026
            job_switchers_pct: 5.7, // residents who changed jobs, down from 6.2% in 2025
            permanent_employment_share_pct: 91.0, // share of resident employees in permanent employment
            pmet_share_employed_residents_pct: 65.2
        },
        budget_2027: { // v4.266 MOF: Budget 2027 to be presented Feb 2027; pre-Budget consultation 12 Nov 2026-6 Jan 2027
            presentation: 'February 2027',
            consultation: '12 Nov 2026 - 6 Jan 2027'
        },
        inflation: 0.9, // v4.235 CPI-All Items full-year 2025 (DOS; was stale 2.5)
        cpf_rates_jan2027: { // v4.328 CPFB primary rate table (jan2027cpfcontributionrates.pdf), citizens/SPR 3rd-yr+, wages >$750
            ow_ceiling_sgd: 8000, effective: '2027-01-01',
            age_55_and_below: { total_pct: 37, employee_pct: 20, employer_pct: 17 },
            age_above_55_to_60: { total_pct: 35.5, employee_pct: 19, employer_pct: 16.5 },
            age_above_60_to_65: { total_pct: 26, employee_pct: 13, employer_pct: 13 },
            age_above_65_to_70: { total_pct: 16.5, employee_pct: 7.5, employer_pct: 9 },
            age_above_70: { total_pct: 12.5, employee_pct: 5, employer_pct: 7.5 },
            senior_note: 'Jan-27: total +1.5pp (>55-60), +1.0pp (>60-65) reaching target rates; extra to RA up to FRS'
        },
        pwm_wages_2027: { // v4.329 MOM PWM sector pages (mom.gov.sg primary): Jan-2027 security; Jul-2027 cleaning step
            security_inhouse_monthly_2027: { security_officer: 2635, senior_security_officer: 2835, security_supervisor: 3065 },
            security_outsourced_hourly_2027: { security_officer: 12.65, senior_security_officer: 13.80, security_supervisor: 14.90, senior_security_supervisor: 16.05 },
            cleaning_monthly_jul2026: { supervisor: 2870, multi_skilled: 2700, outdoor_healthcare_restroom: 2495, general_indoor: 2080 },
            cleaning_monthly_jul2027: { supervisor: 3040, multi_skilled: 2870, outdoor_healthcare_restroom: 2665, general_indoor: 2250 },
            retail_monthly: { // v4.330 MOM retail sector page; periods Sep-Aug
                sep2026: { assistant_supervisor: 2950, senior_cashier: 2680, retail_assistant: 2435 },
                sep2027: { assistant_supervisor: 3100, senior_cashier: 2820, retail_assistant: 2565 }
            },
            food_monthly: { // v4.330 MOM food services page; periods Jul-Jun
                jul2026: { cook: 2470, kitchen_assistant: 2295, stall_assistant: 2220 },
                jul2027: { cook: 2610, kitchen_assistant: 2435, stall_assistant: 2360 }
            },
            waste_collection_monthly: { // v4.330 MOM waste management page (collection sub-sector)
                jul2026: { senior_driver: 3540, hooklift_driver: 3340, driver: 3240 },
                jul2027: { senior_driver: 3750, hooklift_driver: 3550, driver: 3450 }
            },
            landscape_monthly: { // v4.330 MOM landscape page
                jul2026: { supervisor: 3060, assistant_supervisor: 2685, technician: 2490 },
                jul2027: { supervisor: 3220, assistant_supervisor: 2825, technician: 2650 }
            },
            lift_escalator_monthly: { // v4.330 MOM lift & escalator page
                jul2026: { principal_specialist: 3720, supervisor: 3660, senior_specialist: 3420, specialist: 3090 },
                jul2027: { principal_specialist: 3935, supervisor: 3875, senior_specialist: 3620 }
            }
        },
        lqs_2026: { // v4.332 MOM LQS page + parliamentary answer (mom.gov.sg): raised 1 Jul 2026 under Budget 2026
            full_time_monthly_sgd: 1800, previous_full_time_sgd: 1600,
            part_time_hourly_sgd: 10.5, effective: '2026-07-01',
            note: 'minimum salary for locals in firms hiring foreign workers; ~6th percentile of resident FT wages'
        },
        pass_thresholds_jan2027: { // v4.334 MOM EP/S Pass eligibility pages (mom.gov.sg primary), Budget 2026 measures
            effective: '2027-01-01', // new apps from 1 Jan 2027; renewals of passes expiring from 1 Jan 2028
            ep: { general: 6000, general_age45plus: 11500, financial_services: 6600, financial_age45plus: 12700 },
            s_pass: { general: 3600, general_age45plus: 5100, financial_services: 4000, financial_age45plus: 5650 }
        },
        gstv_2026: { // v4.337 MOF Annex A FY2026 (9 Jul 2026 primary PDF): paid Aug 2026
            cash: { max_ai_sgd: 39000, av_up_to_21000_sgd: 850, av_21000_to_31000_sgd: 450, eligible_adults: 1500000 },
            medisave: { max_sgd: 450, eligible_seniors: 710000, by_age_av_bands: { age_65_to_74: [250, 150], age_75_to_84: [350, 250], age_85_and_above: [450, 350] } },
            paid: 'August 2026',
            u_save_fy2026_quarterly: { one_two_room: 190, three_room: 170, four_room: 150, five_room: 130, executive_mg: 110 }, // v4.338 MOH FY2026 U-Save (doubled regular GSTV U-Save; annual max $760)
            scc_rebate_months_fy2026: { min: 1.5, max: 3.5, period: 'Apr 2026 - Jan 2027' } // v4.338 GSTV S&CC rebate range by flat type (MND)
        },
        wis: { // v4.339 CPFB Workfare Income Supplement (cpfb.gov.sg primary): enhanced maxima from Work Year 2025
            employee_max_per_year: { age_30_34: 2450, age_35_44: 3500, age_45_59: 4200, age_60_plus_and_pwd: 4900 },
            cash_pct: 40, cpf_pct: 60,
            note: 'WY2024 maxima were $2,100/$3,000/$3,600/$4,200; PwD receive the 60+ tier at any qualifying age'
        },
        family_support: { // v4.340 MadeForFamilies + LifeSG primaries (updated Oct 2026)
            baby_bonus_current: { cash_gift_total: { first_second_child: 11000, third_and_subsequent: 13000 },
                note: 'replaced by SG Child Support Package from Apr 2027; existing beneficiaries auto-transition, payouts continue' },
            sg_child_support_from_apr2027: { baby_gift: 10000, child_credits_annual_ages_1_16: 2000, cda_first_step: 5000,
                cda_comatch_cap: 5000, psea_topup_age17: 10000, applies_to_born_from: '2027-04-01' },
            medisave_grant_newborns: { born_from_2025_04_01: 5000, born_2015_to_2025_03_31: 4000, born_2012_08_26_to_2014: 3000 }
        },
        tobacco_excise_2026: { // v4.341 Budget 2026 + Singapore Customs (customs.gov.sg primary): +20% from 12 Feb 2026
            increase_pct: 20, effective: '2026-02-12',
            cigarettes_prev_cents_per_stick: 49.1, cigarettes_new_cents_per_stick: 58.9,
            customs_rate_sgd_per_gram: 0.589
        },
        silver_support: { // v4.342 CPFB Silver Support Scheme (cpfb.gov.sg primary): +20% from Jan 2025, PCHI cap raised $1,800->$2,300
            quarterly_by_flat_pchi_le_1500_and_above: { one_two_room: [1080, 540], three_room: [860, 430], four_room: [650, 325], five_room: [430, 215] },
            eligibility_note: 'age 65+, total CPF contributions <=$140,000 by age 55; ~290k seniors'
        },
        skillsfuture_credit: { // v4.343 SSG/MOE: Opening Credit from Jan 2016; Mid-Career from 1 May 2024 (both non-expiring)
            opening_age25_sgd: 500, mid_career_age40_sgd: 4000, mid_career_from: '2024-05-01',
            expired_note: '2020 one-off $500 top-ups (25+, and 40-60 additional $500) expired 31 Dec 2025'
        },
        medishield_life_table_b: { // v4.346 CPFB MediShield Life Premium Table PDF (from 1 Apr 2025, incl 9% GST, before subsidies)
            effective_from: '2025-04-01',
            annual_by_age_next_birthday: { '1-20': 200, '21-30': 295, '31-40': 503, '41-50': 637, '51-60': 903, '61-65': 1131, '66-70': 1326, '71-73': 1643, '74-75': 1816, '76-78': 2027, '79-80': 2187, '81-83': 2303, '84-85': 2616, '86-90': 2785, '91+': 2826 }
        },
        median_income: 5250, // v4.257 SGD/month full-time employed residents excl employer CPF, Jun 2026 (MOM Advance Release 2026)
        median_income_incl_cpf: 6021, // v4.257 incl employer CPF, Jun 2026: +4.3% nominal (from 5,775), +2.2% real
        income_p20: 3270, // 20th percentile incl employer CPF, +3.4% y/y (from 3,164)
        income_growth_nominal: 4.3, // 2026 advance; eased from 5.0% in 2025
        income_growth_real: 2.2, // after inflation
        income_growth_real_p20: 1.3, // 20th percentile real growth, from 3.6% in 2025 (MOM 2026 advance)
        industry_income_2025: { // v4.259 MOM Table 50: median gross monthly income incl employer CPF, Jun 2025
            overall: 5775,
            manufacturing: 6131,
            construction: 4820,
            wholesale_retail: 5197,
            transport_storage: 4000,
            accommodation_food: 3023,
            infocomm: 8190,
            finance_insurance: 9258
        },
        min_wage: null, // No minimum wage (progressive wage model)
        currency: 'SGD',
        exchange_rate_usd: 1.35
    },
    
    housing: {
        hdb_flats: 1177601, // v4.248 DOS residential dwellings stock, end-Jun 2026 (data.gov.sg, updated 19 Nov 2026)
        hdb_resale_median: 628000, // v4.231 median of 2025 resale transactions (HDB-based reporting)
        hdb_resale_price_index: 202.5, // v4.256 Q3 2026 final RPI (HDB, 23 Oct 2026); flash was 202.4
        hdb_rpi_qoq: -0.1, // third consecutive quarterly fall (Q1 -0.1%, Q2 -0.3%, Q3 -0.1%)
        hdb_rpi_peak: 203.7, // Q3 2025 peak
        hdb_resale_transactions_q3_2026: 7645, // +19.5% q/q from 6,396; +5.9% y/y (HDB)
        ura_private_q3_2026: { // v4.270 URA final Q3 2026 stats (23 Oct 2026); index base Q1 2009=100
            price_index: 222.5, price_qoq_pct: 1.4, price_yoy_pct: 3.4,
            rental_index: 164.5, rental_qoq_pct: 1.3 // after +0.7% in Q2 2026
        },
        ura_commercial_q3_2026: { // v4.280 URA commercial statistics Q3 2026 (via Propkaki tracker from URA data.gov.sg)
            office_price_index: 112.2, office_price_qoq_pct: 0.8,
            retail_price_index: 105.5, retail_price_qoq_pct: 1.1,
            office_rental_index: 203.4, office_rental_qoq_pct: 0.8, office_vacancy_pct: 10.0,
            retail_rental_index: 81.2, retail_rental_qoq_pct: 0.7, retail_vacancy_pct: 6.5
        },
        hdb_resale_nov_2026: { // v4.270 99.co flash compilation of HDB registrations, Nov 2026
            transactions: 2063, transactions_oct: 2178, // -5.3% m/m, 4th consecutive monthly fall; +23.2% vs Nov 2025
            price_change_mom_pct: 0.6
        },
        bto_nov_2026: { // v4.271 HDB Nov 2026 BTO sales exercise (Annex A + final application rates, 11 Nov 2026)
            flats: 7964,
            projects: 7,
            project_names: 'Sembawang Anchor, Plantation Dew, Chencharu Acres, Bayshore Sails, Bayshore Oasis, Merpati Meadow, Toa Payoh Hillside',
            applications: 37413, // final application rates as at 11 Nov 2026
            applications_per_flat: 4.7,
            hottest: 'Toa Payoh Hillside 4-room: 6,317 applications for 584 flats',
            first_timer_family_4room_range: '0.7 (Sembawang Anchor) to 7.0 (Toa Payoh Hillside)',
            launch_total_2026: { bto: 19608, sbf: 4320, total: 23928 }, // v4.272 HDB: flats launched in 2026 incl Nov BTO exercise
            sbf_2026_applications: 17399 // v4.272 SBF 2026 compilation from HDB application data
        },
        bto_feb2027_preview: { // v4.283 HDB Feb 2027 exercise preview (via 99.co; HFE docs by 15 Dec 2026)
            flats: 4300, projects: 5, towns: 'Bishan, Tampines, Tengah, Toa Payoh',
            sbf_flats: 5000, bto_2027_plan: 20000, // first of three 2027 BTO exercises; ~9,300 combined with SBF
            note: 'Bishan (Sin Ming) estimated wait under 3 years; Tampines first Community Care Apartments',
            total_exact: 4280, // v4.290 sum of five projects (99.co at-a-glance table of HDB preview)
            projects_breakdown: [
                { town: 'Bishan (Sin Ming)', flats: 1070, classification: 'Plus or Prime' },
                { town: 'Tampines (Simei Road and Upper Changi Road)', flats: 460, classification: 'Standard' },
                { town: 'Tampines Street 11', flats: 330, classification: 'Standard' },
                { town: 'Tengah (Brickland)', flats: 1280, classification: 'Standard' },
                { town: 'Toa Payoh (Mount Pleasant)', flats: 1140, classification: 'Prime' }
            ],
            shorter_wait_flats_2027: 3800, flexi_2room_planned_2027: 7400 // v4.290 HDB 2027 pipeline notes
        },
        bto_waiting_time: 3.5, // years
        home_ownership: 0.89,
        new_towns: ['Tengah', 'Punggol', 'Sengkang'],
        upgrading_programme: 'HIP (Home Improvement Programme)'
    },

    tourism: {
        arrivals_2026_ytd: 14037651, // v4.323 exact sum Jan-Oct 2026 from STB monthly IVA file (20261130); v4.256 rounded ~14.0M
        arrivals_2026_yoy: -0.015, // 1.5% below the same period of 2025 (Jan-Sep was -1.7%)
        october_2026_arrivals: 1385303, // v4.323 exact Oct 2026 (STB monthly file); press rounded 1.39M, +0.5% y/y
        october_2026_exact: { // v4.323 STB MONTHLY_VA_20261130.xlsx primary file (data through Oct 2026)
            overnight_visitors: 1046531,
            avg_length_of_stay_nights: 3.29,
            by_mode: { air: 1137063, land: 121298, sea: 125753 },
            top_markets: { china: 251348, indonesia: 164805, australia: 117218, malaysia: 109191, india: 107918 }
        },
        arrivals_2025: 16900000, // 2025 full year, post-pandemic high (STB)
        receipts_2025: 32800000000, // S$32.8B tourism receipts, all-time record (STB)
        receipts_2026_forecast: 'S$31.0-32.5 billion (STB, Feb 2026)',
        receipts_1h_2026: 15700000000, // S$15.7B tourism receipts in 1H 2026, -0.3% y/y (STB, 15 Oct 2026)
        receipts_1h_yoy: -0.003,
        receipts_q1_2026: 8511000000, // Q1 2026 S$8.51B, +5.2% y/y (STB YTD series)
        receipts_q1_yoy: 0.052,
        receipts_1h_breakdown: { // S$ million, 1H 2026 YTD (STB)
            accommodation: 2426,
            food_beverage: 2233,
            shopping: 2572,
            sightseeing_gaming: 3576,
            other: 4908
        },
        receipts_1h2026_components_yoy_pct: { // v4.277 computed from STB YTD series (1H26 vs 1H25, S$M) + Annex A cross-check
            accommodation: -5.3, food_beverage: -6.2, shopping: 2.9, sightseeing_gaming: 2.3, other: 1.6
        },
        receipts_q2_2026: 7204000000, // v4.277 derived: 1H S$15,715M minus Q1 S$8,511M (STB YTD series)
        receipts_q2_2026_yoy: -0.062, // vs Q2 2025 S$7,679M derived likewise
        events_q4_2026: [ // v4.277 STB media note event calendar (15 Oct 2026)
            { name: 'BTS WORLD TOUR ARIRANG', dates: '17, 19, 20, 22 Dec 2026 (4 nights)' },
            { name: 'Singapore FinTech Festival 2026', dates: '18-20 Nov 2026' },
            { name: 'BYD Singapore International Marathon', dates: '4-6 Dec 2026' }
        ],
        receipts_q3_status: 'Q3 2026 not yet released (STB quarterly series ends at 2Q)',
        source_markets_2026: { // Jan-Oct 2026 arrivals (STB, Nov 2026)
            mainland_china: { arrivals: 2900000, yoy: 0.05 }, // largest market
            indonesia: { arrivals: 1800000, yoy: -0.10 },
            australia: { arrivals: 1000000, yoy: 0.01 },
            october_china: 251348 // v4.323 exact; largest source market in October 2026 (STB monthly file)
        },
        receipts_markets_1h2026: { // v4.276 STB media note (15 Oct 2026): top receipt markets, 1H 2026 (excl. SEG)
            mainland_china_sgd_b: 2.3, china_yoy: 0.01,
            indonesia_sgd_b: 1.3, indonesia_yoy: -0.08,
            australia_sgd_b: 1.1, australia_yoy: 0.03,
            usa_sgd_m: 889, india_sgd_m: 840
        },
        arrivals_jan_sep_2026: 12700000, // v4.276 STB: Jan-Sep 2026 arrivals 12.7M, -2% y/y (Sep alone 1.2M, -2%)
        arrivals_jan_sep_yoy: -0.02,
        arrivals_sep_2026: 1200000,
        arrivals_markets_jan_sep_2026: { // v4.278 STB IVA Jan-Sep 2026 exact counts (via TripDataset compilation)
            mainland_china: { arrivals: 2616886, yoy_pct: 4.8 },
            japan: { arrivals: 517964, yoy_pct: 8.6 },
            south_korea: { arrivals: 398264, yoy_pct: -13.1 },
            taiwan: { arrivals: 372855, yoy_pct: 11.3 },
            indonesia: { arrivals: 1655857, yoy_pct: -9.9 }, // v4.308
            malaysia: { arrivals: 933699, yoy_pct: 0.2 }, // v4.308
            australia: { arrivals: 926362, yoy_pct: 0.7 }, // v4.308
            india: { arrivals: 868043, yoy_pct: -6.0 }, // v4.308
            usa: { arrivals: 539837, yoy_pct: 1.5 } // v4.308
            , philippines: { arrivals: 494250, yoy_pct: -7.8 } // v4.309
            , united_kingdom: { arrivals: 409765, yoy_pct: -7.9 } // v4.309
            , hong_kong: { arrivals: 247627, yoy_pct: -6.6 } // v4.309
            , thailand: { arrivals: 270317, yoy_pct: -4.2 } // v4.310
            , vietnam: { arrivals: 265307, yoy_pct: -2.9 } // v4.310
            , germany: { arrivals: 261553, yoy_pct: -3.1 } // v4.310
            , france: { arrivals: 149906, yoy_pct: -5.3 } // v4.311
            , new_zealand: { arrivals: 123435, yoy_pct: -1.1 } // v4.311
            , canada: { arrivals: 113693, yoy_pct: 0.9 } // v4.311
            , bangladesh: { arrivals: 105293, yoy_pct: -9.3 } // v4.312
            , italy: { arrivals: 78689, yoy_pct: -4.5 } // v4.312
            , netherlands: { arrivals: 74934, yoy_pct: -0.4 } // v4.312
            , switzerland: { arrivals: 69412, yoy_pct: -2.4 } // v4.313
            , uae: { arrivals: 66226, yoy_pct: -15.4 } // v4.313
            , spain: { arrivals: 53525, yoy_pct: -15.3 } // v4.313
            , russia: { arrivals: 51010, yoy_pct: -0.1 } // v4.314
            , sri_lanka: { arrivals: 50879, yoy_pct: 0.3 } // v4.314
            , brunei: { arrivals: 37937, yoy_pct: -3.5 } // v4.314
            , belgium_luxembourg: { arrivals: 29801, yoy_pct: 0.7 } // v4.315
            , south_africa: { arrivals: 25498, yoy_pct: 11.3 } // v4.315
            , denmark: { arrivals: 23271, yoy_pct: -0.1 } // v4.315
            , sweden: { arrivals: 22814, yoy_pct: -1.8 } // v4.316
            , finland: { arrivals: 20035, yoy_pct: 4.4 } // v4.316
            , norway: { arrivals: 19668, yoy_pct: 0.2 } // v4.316
            , ireland: { arrivals: 19649, yoy_pct: -9.6 } // v4.317
            , israel: { arrivals: 18644, yoy_pct: 8.9 } // v4.317
            , saudi_arabia: { arrivals: 17902, yoy_pct: -26.7 } // v4.317
            , pakistan: { arrivals: 14978, yoy_pct: -7.6 } // v4.318
            , mauritius: { arrivals: 3881, yoy_pct: 3.9 } // v4.318
            , kuwait: { arrivals: 2598, yoy_pct: -62.0 } // v4.318
            , egypt: { arrivals: 2024, yoy_pct: -16.6 } // v4.319
            , iran: { arrivals: 1676, yoy_pct: -59.5 } // v4.319
        },
        arrivals_by_mode_jan_sep_2026: { // v4.292 STB IVA by mode of transport, Jan-Sep 2026 (via TripDataset)
            air: 10146142, sea: 1192126, land: 1312516, air_share_pct: 80.2
        },
        fastest_growing_market_jan_sep_2026: { // v4.307 STB IVA via TripDataset compilation
            market: 'Myanmar', arrivals: 149420, yoy_pct: 22.7
        },
        hotels_jan_sep_2026: { // v4.278 STB Hotel Statistics Monthly (updated 30 Oct 2026), Jan-Sep 2026
            occupancy: 0.827, arr_sgd: 275.3, revpar_sgd: 227.6, room_revenue_sgd_b: 4.08,
            by_size: {
                large: { occupancy_pct: 83.5, arr_sgd: 300 },
                medium: { occupancy_pct: 79.7, arr_sgd: 253.2 },
                small: { occupancy_pct: 83.7, arr_sgd: 139.3 }
            }
        },
        hotels_oct2026: { // v4.290 HVS reporting (STB hotel data): F1-driven record October 2026
            occupancy_pct: 85, occupancy_yoy_pct: 2.6, // highest October occupancy since 2019
            adr_sgd: 400.74, adr_yoy_pct: 5.3,
            revpar_sgd: 340.49, revpar_yoy_pct: 8.1, // record monthly ADR and RevPAR, peaked GP weekend 10 Oct
            note: 'Formula 1 Singapore Grand Prix weekend drove record monthly ADR and RevPAR in Oct 2026'
        },
        hotel_occupancy_2025: 0.819, // from 81.4% in 2024 (STB)
        hotel_occupancy_2024: 0.814,
        hotel_arr_sgd: 273.56, // average room rate 2025, -1% y/y
        hotel_revpar_sgd: 224.04, // revenue per available room 2025
        hotel_q1_2026: { // STB data via Singapore Business Review, May 2026
            occupancy: 0.8309, // Q1 2026 average occupancy
            occupancy_q1_2025: 0.8054,
            arr_sgd: 274.96, // average room rate Q1 2026
            arr_yoy: 0.016 // +1.6% y/y
        },
        forecast_2026: '17-18 million arrivals (STB, Feb 2026)',
        period: '2026-01..2026-10'
    },

    climate_nov_2026: { // v4.271 NEA/MSS advisory, 16 Nov 2026 (forecast for remainder of November)
        ne_monsoon_onset: 'second fortnight of Nov 2026',
        rainfall_2nd_fortnight: 'slightly above long-term average over most parts of the island',
        daily_max_temp_c: '32-34 on most days, slightly above 34 on a few days',
        rainy_day_low_c: 23
    },
    climate_dec_2026: { // v4.273 NEA/MSS advisory for first fortnight of Dec 2026 (prevailing NE monsoon)
        first_fortnight_rainfall: 'slightly above long-term average over most parts of the island',
        pattern: 'thundery showers on most days, extending into the evening on a few days; widespread and heavy on some days',
        daily_max_temp_c: '32-34 on most days',
        rainy_day_low_c: 23,
        nov_2nd_fortnight_peak_rainfall_mm: 105.0 // v4.324 NEA review 16-30 Nov 2026: Seraya Road 29 Nov + West Coast Road 30 Nov
    },

    aviation: {
        changi_passengers_2026_ytd: 58300000, // Jan-Oct 2026 passenger movements (CAG, Oct 2026 release)
        changi_jan_sep_2026: 52200000, // +0.4% y/y, +3.4% vs Jan-Sep 2019
        changi_october_2026: 6020000, // 6.02M passenger movements in Oct 2026
        changi_oct_2026_aircraft_movements: 32348, // v4.263 CAAS monthly via data.gov.sg: 16,163 arr + 16,185 dep
        changi_oct_2026_transit_pax: 52611, // v4.263 passengers in transit, Oct 2026
        changi_oct_2026_cargo_tonnes: 201455, // v4.263 air cargo tonnes Oct 2026 (imports 107,427 / exports 94,028)
        changi_q3_2026: 17400000, // Jul-Sep 2026, +0.4% y/y (CAG Q3 2026)
        changi_q3_yoy: 0.004,
        terminal_5_capacity: 50000000, // T5 design capacity; groundbreaking May 2025, mid-2030s opening
        terminal_5_status: 'construction on track for mid-2030s (MOT, 2026)',
        terminal_5_total_capacity: 140000000, // Changi total capacity toward 140M with T5
        city_links_current: 170,
        city_links_target: 200, // by mid-2030s
        t5_ground_transport: 'Thomson-East Coast Line + Cross Island Line',
        period: '2026-01..2026-10'
    },

    healthcare: {
        acute_hospitals: 20, // MOH, 2025 (19 in 2023, 20 in 2024-25)
        acute_beds: 12767, // MOH, 2025 (12,025 in 2022 -> 12,620 in 2023 -> 12,767 in 2025 after Woodlands Health opened mid-2024)
        avg_bor_target: 80, // MOH modelled annual average public-hospital bed occupancy rate
        bor_recommended_max: 85, // MOH: below 85% leaves surge capacity
        sengkang_bor_2026: 94, // highest in 2026; 95%+ on about half of all days
        ward_wait_hours_median: 6.6, // longest median wait for a ward bed in 2026 (Sengkang General)
        ae_monday_patients: 3200, // average Monday A&E attendance; busiest day
        ae_saturday_patients: 2430, // average Saturday
        doctors_per_1000: 2.91, // 291 per 100,000, 2024 (MOH; Western Pacific avg 232)
        nurses_per_1000: 7.8, // MOH health-facilities table, latest year
        doctors_total_2023: 16753, // 63% public, 29% private, ~8% not in active practice
        acute_admissions_2025: 658221, // MOH/data.gov.sg, updated 19 Nov 2026 (2024: 644,945)
        acute_admissions_public: 548517,
        acute_admissions_nonpublic: 109704,
        psychiatric_admissions_2025: 11154,
        community_hospital_admissions_2025: 30231,
        ae_attendances_2025: 1121024,
        soc_attendances_2025: 5728143,
        polyclinic_attendances_2025: 7354797,
        day_surgeries_2025: 527316,
        period: '2025-2026'
    },

    transport: {
        mrt_lines: 6,
        mrt_stations: 146, // v4.226 verified Oct 2026 (Propkaki/LTA, interchanges counted once)
        mrt_stations_post_tel5: 149, // v4.246 from 26 Dec 2026: +Bedok South, Sungei Bedok, Xilin (LTA)
        rail_network_km: 271.3, // v4.226 verified Oct 2026 (DOS via Propkaki compilation)
        rail_network_km_post_tel5: 275.6, // v4.246 TEL5 2.1km + DTL3e 2.2km = +4.3km from 26 Dec 2026 (LTA)
        tel5_dtl3e_opening: '2026-12-26T12:00:00+08:00', // LTA: passenger service from 12 noon
        tel5_dtl3e_km: 4.3,
        tel5_dtl3e_new_stations: ['TE30 Bedok South', 'TE31/DT37 Sungei Bedok', 'DT36 Xilin'],
        tel_stations_after: 29, // TEL from Bayshore to Sungei Bedok (LTA)
        tel_length_km_after: 42.8,
        tel5_time_saved_min: 25, // up to 25 minutes saved (LTA)
        tel5_journeys: [ // LTA news release, Nov 2026 (verified against lta.gov.sg)
            { from: 'Havelock', to: 'Changi Business Park', before_min: 70, after_min: 45 },
            { from: 'Marine Parade', to: 'Tampines', saved_up_to_min: 10 }
        ],
        tel_future_t5_daily_commuters: 1000000, // TEL with Changi T5 extension to serve ~1M daily commuters long-term (LTA)
        fare_review_2026: { // v4.326 PTC FRE 2026 primary (ptc.gov.sg): fares from 26 Dec 2026
            formula_output_pct: 5.3, deferred_in_pct: 9.4, max_allowable_pct: 14.7,
            granted_pct: 7.0, deferred_after_pct: 7.7,
            adult_card_cents: { up_to_3_2km: 12, over_3_2km: 13 },
            concession_card_cents: 5, adult_cash_cents: 20, concession_cash_cents: 10,
            monthly_passes: 'unchanged', wtcs_card: 'no change', pt_vouchers_sgd: 80,
            effective: '2026-12-26'
        },
        utility_tariffs_q4_2026: { // v4.327 SP Group release 30 Sep 2026 (spgroup.com.sg primary), wef 1 Oct-31 Dec 2026
            electricity_ex_gst_cents_per_kwh: 28.59, // down 3.32c (-10.4%) from Q3 31.91c
            electricity_incl_gst_cents_per_kwh: 31.16, // incl 9% GST
            gas_ex_gst_cents_per_kwh: 21.45,
            hdb_4room_avg_monthly_bill_delta_sgd: -12.99 // before GST, vs Q3 2026
        },
        carbon_tax_sgd_per_tonne: 45, // v4.336: 2026-2027 rate (was $5 2019-23, $25 2024-25; $50-80 viewed by 2030) - Budget/NEA announcements
        water_price_sgd_per_m3: { first_40: 3.24, above_40: 4.39 }, // v4.336 PUB all-in (tariff+conservation tax+waterborne fee) before GST from 1 Apr 2025
        mrt_daily_rides: 3490000, // 2025 average daily MRT rides (LTA/SingStat M651351)
        bus_daily_rides: 3841000, // 2025 average daily public-bus rides (LTA)
        lrt_daily_rides: 209000, // 2025 average daily LRT rides (LTA)
        public_transport_daily_rides: 7540000, // 2025 combined daily rides, +1.09% y/y (LTA)
        bus_services: 360, // v4.247 ~360 routes (LTA presentation Jun 2026; LTA site: more than 350 daily)
        electric_buses_2026: '660 e-buses (incl. first large e-double-decker order) deploying from end-2026', // v4.216 LTA
        electric_targets: '50% electric bus fleet by 2030, 100% cleaner-energy by 2040',
        taxi_fleet: 11827, // v4.247 LTA vehicle population Sep 2026 (M06B); P2P fleet Oct-26: 11,709
        private_hire: 98621, // v4.247 private-hire cars Sep 2026 (LTA M06B summary; was stale 70,000)
        coe_category_a: 115001, // Dec 2026 2nd exercise LTA COE Cat A QP (probe 31 Dec 2026)
        coe_category_b: 128989, // 9 Dec 2026 Cat B back above Cat A
        coe_category_c: 93001, // 9 Dec 2026 goods vehicles & buses
        coe_category_d: 10501, // 9 Dec 2026 motorcycles
        coe_category_e: 128889, // 9 Dec 2026 open category, -5.2% from 136,000
        coe_round: '2026-12-09',
        coe_exercise_dec2026_1: { // v4.265 LTA OneMotoring results, 9 Dec 2026 1st exercise
            total_quota: 3236,
            total_bids: 4203,
            cat_a_quota: 1189, cat_a_bids: 1482,
            cat_b_quota: 951, cat_b_bids: 1139,
            cat_e_quota: 269
        },
        petrol_95_per_litre: 3.56, // 12 Dec 2026 pump price, SGD/L (pricehip: S$3.50 Smart Energy - S$3.60 Esso/Sinopec; majors 3.56)
        erp_gantries: 33,
        erp_note: '33 operational gantries charge until 31 Dec 2026; all 95 removed/modified by Jun 2027',
        erp2_transition: '2027-01-01',
        erp2_system: 'Satellite (GNSS) charging, OBU mandatory, blue oval markings replace gantries',
        erp2_2027: { // v4.266 LTA announcement 7 Dec 2026 (via CNA/MSN reporting): full ERP 2 transition 1 Jan 2027
            from: '2027-01-01',
            obu_mandatory: 'by law for all Singapore-registered vehicles',
            obu_fitted: '99% of eligible vehicles fitted as of 1 Dec 2026 (~8,000 remaining)',
            gantry_phaseout: 'gantries phased out from 1 Jan 2027; all 95 modified/removed by Jun 2027',
            markings: 'oval blue markings + ERP Charge Zone signs at charging locations',
            obu_notifications: 'alert before charging locations; show prevailing charge and amount charged',
            payment: 'CEPAS only (NETS Motoring / EZ-Link Motoring)',
            pricing_basis: 'congestion-based for now; no immediate distance-based pricing'
        },
        erp_dec2026: { // v4.320 LTA ERP rate revision (release 16 Nov 2026)
            school_holiday_reductions: { locations: 12, time_periods: 31, from: '2026-11-23', to: '2026-12-31',
                locations_list: ['AYE before Alexandra towards City', 'AYE After Jurong Town Hall towards City (Set of 3 Gantries)', 'Southbound CTE before Braddell Road', 'Southbound CTE after Braddell Road and PIE slip road into Southbound CTE (Set of 4 Gantries)', 'Southbound CTE Auxiliary Lane to PIE (Changi)/Serangoon Road', 'Northbound CTE after PIE (Set of 2 Gantries)', 'Northbound CTE before PIE', 'MCE Eastbound before exit to Central Boulevard and at slip road from Marina Boulevard (Set of 2 Gantries)', 'KPE(ECP) after Defu Flyover', 'PIE (Adam and Mount Pleasant) (Set of 2 Gantries)', 'PIE (Kallang Bahru & Slip road into Bendemeer) (Set of 2 Gantries)', 'Westbound PIE before Eunos Link'] }, // v4.321 LTA release tables
            jan2027_increases: [
                { location: 'PIE (Kallang Bahru & slip road into Bendemeer)', time: '08:30-09:00', from_sgd: 4, to_sgd: 5 },
                { location: 'Northbound CTE before PIE', time: '17:00-17:30', from_sgd: 0, to_sgd: 1 }
            ],
            orchard_saturday_review: 'assessing resumption of Orchard cordon Saturday ERP next quarter (Saturday speeds below optimal since Oct 2025)'
        },
        rail_2027_outlook: { // v4.266 LTA rail programme reporting (2026)
            new_mrt_line_2027: 'none scheduled to open in 2027',
            rts_link: 'Johor Bahru RTS Link expected to start passenger service Feb 2027, subject to safety approvals',
            jrl_stage_1: 'target around mid-2028; interim shuttle buses planned from 2H 2027'
        },
        rail_reliability_oct2026: { // v4.279 LTA rail service reliability (updated 19 Nov 2026; Oct-26 provisional, 12-month moving average)
            overall_mkbf_train_km: 3140000, // mean km between delays >5 min, overall MRT network
            overall_mkbf_sep2026: 3380000,
            overall_mkbf_nov2025: 1610000,
            by_line_oct2026: { NSL: 2490000, EWL: 3360000, NEL: 4510000, CCL: 1970000, DTL: 4180000 }
        },
        rail_reliability_history: { // v4.285 LTA historical annex (updated 13 Mar 2026): annual overall MRT MKBF train-km
            overall_annual_mkbf: { 2020: 1450000, 2021: 1990000, 2022: 2090000, 2023: 2080000, 2024: 1980000, 2025: 1610000 }
        },
        monthly_ridership_2025: { // v4.280 LTA PT Ridership Monthly 2019-2025 PDF (average daily ridership, '000s)
            mrt_peak_daily: 3691000, mrt_peak_month: 'Jul 2025',
            mrt_dec2025_daily: 3261000, // school-holiday trough
            bus_peak_daily: 4025000, bus_dec2025_daily: 3544000
        },
        p2p_oct2026: { // v4.281 LTA P2P Info 2026: point-to-point fleet and trips, Oct 2026
            taxi_fleet_total: 11709, taxi_fleet_jan2026: 12178,
            comfort_taxis: 5496, grabcab_taxis: 605, // GrabCab fleet growing from 345 in Jan-26
            street_hail_daily_trips_k: 40, ride_hail_daily_trips_k: 600, // average daily trips Oct-26 ('000)
            tdvl_holders: 88216, pdvl_holders: 64848 // valid vocational licence holders, Oct-26
        },
        coe_quota_nov26_jan27: { // v4.282 LTA COE quota allocation Annex A: Nov 2026-Jan 2027 bidding exercises
            total: 19298, prev_quarter_total: 19085, // Aug-Oct 2026
            by_category: { A: 7134, B: 5707, C: 1873, D: 3004, E: 1580 },
            growth_policy: '0% per annum for Cat A, B and D until 31 Jan 2028; Cat C 0.25% per annum'
        },
        taxi_qos_sep2026: { // v4.282 LTA QoS standards for Sep 2026 (SSOL taxi operators)
            demerit_point_fails: ['Prime', 'Trans-Cab'], // standard: ≤6 demerit points per first 100k trips
            note: 'all SSOL operators passed accident and inspection standards; RSOL (ride-hail) operators all pass'
        },
        vehicle_population_sep2026: { // v4.284 LTA M06B motor vehicles by type, population as at Sep 2026
            total: 1005012,
            cars_excl_private_hire: 554806, private_hire_cars: 98621, taxis: 11827,
            buses: 18692, goods_other: 165771, motorcycles: 155295
        },
        new_registrations_2026: { // v4.287 LTA M02 new registrations under Vehicle Quota System
            jan_nov_total: 69533, jan_nov_cat_a: 27247, jan_nov_cat_b: 22208, jan_nov_cat_d: 11419,
            nov2026_total: 6317, total_2025: 75677, total_2024: 65228
        },
        car_registrations_2026: { // v4.286 LTA M03 new car registrations by make, 2H 2026 monthly (BYD electric)
            byd_ev_monthly_jul_nov: [995, 857, 960, 870, 876],
            byd_total_nov2026: 1050 // v4.288 BYD EV 876 + plug-in hybrid 174 registrations in Nov-26 (LTA M03)
        },
        autonomous_vehicles: 'trial_phase'
    },
    
    current_developments: {
        'tengah': {
            name: 'Tengah New Town',
            type: 'hdb_new_town',
            status: 'residents_moving_in',
            description: 'Singapore\'s newest HDB town (~28k residents by late 2026, 57k by ~2028); new bus services 873/874 (Oct 2026) + City Direct 674',
            completion: 2028
        },
        'jurong_lake_district': {
            name: 'Jurong Lake District',
            type: 'cbd',
            status: 'under_development',
            description: 'Singapore\'s 2nd CBD',
            completion: 2030
        },
        'greater_southern_waterfront': {
            name: 'Greater Southern Waterfront',
            type: 'redevelopment',
            status: 'planning',
            description: 'Redevelopment of Tanjong Pagar port area',
            completion: 2040
        },
        'changi_terminal_5': {
            name: 'Changi Airport Terminal 5',
            type: 'airport',
            status: 'under_construction',
            description: 'New terminal to handle 50 million passengers — groundbreaking May 2025, opening mid-2030s (v4.218 corrected from 2030)',
            completion: 2035
        },
        'cross_island_line': {
            name: 'Cross Island Line',
            type: 'mrt',
            status: 'under_construction',
            description: 'New MRT line across the island',
            completion: 2030
        },
        'jurong_region_line': {
            name: 'Jurong Region Line',
            type: 'mrt',
            status: 'under_construction',
            description: 'New MRT line in western Singapore (Stage 1 opening mid-2028, delayed ~6 months; interim shuttle buses from 2H 2027)',
            completion: 2028
        },
        'circle_line_stage_6': {
            name: 'Circle Line Stage 6',
            type: 'mrt',
            status: 'opened_2026-07-12',
            description: 'Keppel, Cantonment & Prince Edward Road stations complete the full Circle Line loop (HarbourFront–Marina Bay)'
        },
        'tel5_dtl3e': {
            name: 'Thomson-East Coast Line Stage 5 + Downtown Line 3 Extension',
            type: 'mrt',
            status: 'opening_2026-12-26',
            description: 'Bedok South (TE30), Sungei Bedok interchange (TE31/DT37) & Xilin (DT36) — TEL completes at 29 stations/42.8km, DTL at 37 stations'
        },
        'rts_link': {
            name: 'RTS Link — Woodlands North to Johor Bahru',
            type: 'rail',
            status: 'opening_2027-01',
            description: 'Cross-border MRT link to JB Sentral; supported by new bus service 968'
        },
        'erp2': {
            name: 'ERP 2 Satellite Road Pricing',
            type: 'road_pricing',
            status: 'transition_2027-01-01',
            description: 'GNSS-based charging replaces physical gantries (removed Oct 2026–Jun 2027); blue oval markings + OBU alerts'
        }
    },
    
    current_issues: {
        'cost_of_living': {
            name: 'Cost of Living',
            severity: 'high',
            description: 'Rising housing, food, and transport costs',
            government_response: 'CDC vouchers, GST vouchers, housing grants'
        },
        'aging_population': {
            name: 'Aging Population',
            severity: 'high',
            description: 'Rising median age, declining birth rate',
            government_response: 'Baby bonuses, childcare subsidies, silver housing'
        },
        'foreign_workers': {
            name: 'Foreign Worker Management',
            severity: 'medium',
            description: 'Balancing foreign worker needs with local employment',
            government_response: 'Work permit regulations, fair consideration framework'
        },
        'climate_change': {
            name: 'Climate Change',
            severity: 'high',
            description: 'Rising sea levels, extreme weather',
            government_response: 'Coastal protection, green plan 2030'
        },
        'digital_transformation': {
            name: 'Digital Transformation',
            severity: 'medium',
            description: 'AI, automation, digital economy',
            government_response: 'Smart Nation initiative, SkillsFuture'
        }
    },
    
    current_events_2026: [
        'National Day Parade 2026 at Marina Bay',
        'Singapore F1 Grand Prix 2026',
        'Great Singapore Sale 2026',
        'Singapore Airshow 2026',
        'World Cities Summit 2026',
        'Singapore International Festival of Arts 2026',
        'Chingay Parade 2026',
        'Thaipusam 2026',
        'Hari Raya Puasa 2026',
        'Deepavali 2026',
        'Christmas in the Tropics 2026'
    ],
    
    current_prices_2026: {
        'chicken_rice': 4.50,
        'kopi': 1.50,
        'mrt_trip': 1.50,
        'taxi_flagdown': 4.10,
        'petrol_95': 2.85,
        'hdb_4room_resale': 550000,
        'condo_median': 1800000,
        'electricity_kwh': 0.2859, // v4.327 Q4 2026 household tariff ex-GST (SP Group); was rounded 0.28
        'mobile_plan': 30,
        'netflix': 15,
        'spotify': 10
    },
    
    current_news_2026: [
        'Circle Line Stage 6 opens 12 Jul 2026 — full circle loop completed (Keppel, Cantonment, Prince Edward Road)',
        'TEL Stage 5 + Downtown Line 3 Extension open 26 Dec 2026: Bedok South, Sungei Bedok interchange, Xilin',
        'ERP gantries come down: satellite ERP 2 charging begins 1 Jan 2027, blue oval markings replace gantries',
        'New Tengah bus services 873/874 launch Oct 2026 for Singapore\'s newest HDB town',
        'RTS Link Woodlands North to Johor Bahru set to open Jan 2027',
        'Jurong Region Line Stage 1 opening mid-2028; interim shuttle buses from 2H 2027',
        'Cross Island Line Phase 1 on track for 2030 — Singapore\'s longest fully underground MRT line',
        'Changi Airport Terminal 5 construction on track',
        'Singapore F1 Grand Prix 2026 at Marina Bay',
        'New hawker centres open in Tengah'
    ]
};

export function getCurrentState() {
    return SingaporeCurrentState;
}

export function getCurrentNews() {
    return SingaporeCurrentState.current_news_2026;
}

export function getCurrentEvents() {
    return SingaporeCurrentState.current_events_2026;
}

export function getCurrentPrice(item) {
    return SingaporeCurrentState.current_prices_2026[item] || null;
}

export function getGovernmentInfo() {
    return SingaporeCurrentState.government;
}

export function getDemographics() {
    return SingaporeCurrentState.demographics;
}

export function getEconomyInfo() {
    return SingaporeCurrentState.economy;
}

export function getHousingInfo() {
    return SingaporeCurrentState.housing;
}

export function getTransportInfo() {
    return SingaporeCurrentState.transport;
}

export function getCurrentDevelopments() {
    return SingaporeCurrentState.current_developments;
}

export function getCurrentIssues() {
    return SingaporeCurrentState.current_issues;
}
