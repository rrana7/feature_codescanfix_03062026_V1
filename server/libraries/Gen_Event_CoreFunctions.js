//© 2022 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
//Confidential information, distribution is restricted and only permissible subject to KPMG Approval.
"use strict";
var XDate = require("./xdate.min.js");

function cashFlowsEngine(lnEventUPBEffPd, lnFstInsDueDate, lnMaturityDate, lnAmortAccrStDate, lnPmtEffUPBDate, eventType, lnEvEffTerm,
    lnPmtEffAmortTerm, lnBorrowerNoteRate, lnFNMAAccrualRate, UPB, initialCostBasis, lnPmtEffUPBAmt, lnPrincForbBalAmt, lstBusEventProc, effYieldFromSetUp,
    modCancellationWithNoRequestPriorToMod, lnActualAmortMethodTypeCd, lnSimpleContrAmortInd, taxGaap, lnProdType, lnAmortAccrEndDate, lnTaxSigModInd, lnStepUpDownTypeCode, priorUPB,
    lnHyARMInd, armLnFwdBorrowerNoteRate, armLnFwdFNMAAccrRate, armLnRateResetDate, lnFwdBorrNoteRate1, lnFwdBorrNoteRate2, lnFwdPmt1, lnFwdPmt2,
    lnIntOnlyEndDate, lnRateResetDate1, lnRateResetDate2, lnFwdFNMAAccrualRate1, lnFwdFNMAAccrualRate2,
    lnFwdBorrNoteRate3, lnFwdBorrNoteRate4, lnRateResetDate3, lnRateResetDate4, lnFwdFNMAAccrualRate3, lnFwdFNMAAccrualRate4) {    
    
    //Set Default values when falsey
    lnPrincForbBalAmt = lnPrincForbBalAmt || 0
    initialCostBasis = initialCostBasis || 0
    lnPmtEffUPBAmt = lnPmtEffUPBAmt || 0
    armLnFwdBorrowerNoteRate = armLnFwdBorrowerNoteRate || 0
    lnFwdBorrNoteRate2 = lnFwdBorrNoteRate2 || 0
    lnFwdBorrNoteRate1 = lnFwdBorrNoteRate1 || 0
    lnBorrowerNoteRate = lnBorrowerNoteRate || 0
    armLnFwdFNMAAccrRate = armLnFwdFNMAAccrRate || 0
    lnFwdFNMAAccrualRate2 = lnFwdFNMAAccrualRate2 || 0
    lnFwdFNMAAccrualRate1 = lnFwdFNMAAccrualRate1 || 0
    lnFNMAAccrualRate = lnFNMAAccrualRate || 0
    armLnRateResetDate = armLnRateResetDate || undefined
    lnIntOnlyEndDate = lnIntOnlyEndDate || undefined
    lnRateResetDate1 = lnRateResetDate1 || undefined
    lnRateResetDate2 = lnRateResetDate2 || undefined

    //Declare Variables (Only Variable Types)
    var myCashFlowsArray = []
    var netCashFlows = []
    var amResponse = ""
    var period = 0
    var baloonFlag = 0
    var intOnlyFlag = 0
    var hybridARMFlag = 0
    var borrowerRate = 0
    var passThruRate = 0
    var principal = 0
    var borrowerPmt = 0
    var grossInterest = 0
    var passThruInterest = 0
    var partialMonthIntFactor = 0
    var NPV = 0
    var intIncome = 0
    var amortizationLiq = 0
    var npv = 0
    var npvEndDate = 0
    var myTempCalc = ""
    var mySLRemTerm = 0
    var mySLAmortization = 0
    var myTotalGrossInterest = 0
    var myProjectedPrincipalAmt = 0
    var myProjectedPrincipalStPd = 0
    var amortizationTerm = 0

    // Exit if maturity date is before current period
    const maturityDatePrd = Number(new XDate(lnMaturityDate).toString('yyyyMM'));
    if (maturityDatePrd < lnEventUPBEffPd) {
        amResponse += '{Loan Amortization Amount: 0,';
        amResponse += 'Loan Amortization Factor: 0,';
        amResponse += `Loan Unamortized Cost Basis Amount: ${ initialCostBasis },`;
        amResponse += 'Loan Amortization Amount: No Amortization,';
        amResponse += 'Loan Weighted Average Life: 0,';
        amResponse += 'Loan Amortization Carrying Amount: 0,';
        amResponse += 'Loan Projected Unpaid Principal Balance Amount: 0}';
        
        return amResponse;
    }

    //If the unamortized basis fully offsets the UPB, eff yield = 0, no calculations needed.
    if (eventType == "SETUP" && (UPB + initialCostBasis) == 0) {
        return 0
    }

    //Declare Variables with Initial Values
    var periodDate = XDate(String(lnEventUPBEffPd).substring(0,4),String(lnEventUPBEffPd).substring(4,6)-1,XDate(lnFstInsDueDate).getDate()).toLocaleDateString()
    var periodOneDate = XDate(periodDate).addMonths(1).toLocaleDateString()
    var endingBalance = UPB
    var totalCashFlows = - (UPB + initialCostBasis)    
    var carryValue = UPB + initialCostBasis
    var unamortizedBasis = carryValue - endingBalance 
    var unamortizedBasisLiq = carryValue - endingBalance
    var unamortizedBasisSL = carryValue - endingBalance
    var unamortizedBasisIOI = carryValue - endingBalance

    //Calculate Loan Term
    // if (Math.max(XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1).diffMonths(XDate(XDate(lnFstInsDueDate).getFullYear(), XDate(lnFstInsDueDate).getMonth(), 1)),0) > 1) {
    //     var paymentTerm = XDate(XDate(lnFstInsDueDate).getFullYear(), XDate(lnFstInsDueDate).getMonth(), 1).diffMonths(XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)) + 1 + Math.max(0,(lnPmtEffAmortTerm-lnEvEffTerm))
    // } else {
    //     var paymentTerm = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1).diffMonths(XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)) + Math.max(0,(lnPmtEffAmortTerm-lnEvEffTerm))
    // };
    var paymentTerm;
    if (lnPmtEffAmortTerm - lnEvEffTerm > 0){
        paymentTerm = lnPmtEffAmortTerm
    } else {
        if (Math.max(XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1).diffMonths(XDate(XDate(lnFstInsDueDate).getFullYear(), XDate(lnFstInsDueDate).getMonth(), 1)), 0) > 1) {
            paymentTerm = XDate(XDate(lnFstInsDueDate).getFullYear(), XDate(lnFstInsDueDate).getMonth(), 1).diffMonths(XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)) + 1 + Math.max(0, (lnPmtEffAmortTerm - lnEvEffTerm))
        } else {
            paymentTerm = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1).diffMonths(XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)) + Math.max(0, (lnPmtEffAmortTerm - lnEvEffTerm))
        }
    };

    //Calculate Loan Interest Only/*
    var IntOnlyTerm;
    if (lnIntOnlyEndDate != undefined && armLnRateResetDate != undefined
        && XDate(lnIntOnlyEndDate) < XDate(armLnRateResetDate)
        && lnHyARMInd == 'Yes'
        && (lnPmtEffAmortTerm - lnEvEffTerm > 0)) {
        IntOnlyTerm = XDate(XDate(lnAmortAccrStDate).getFullYear(), XDate(lnAmortAccrStDate).getMonth(), 1).diffMonths(XDate(XDate(lnIntOnlyEndDate).getFullYear(), XDate(lnIntOnlyEndDate).getMonth(), 1))
    } else {
        IntOnlyTerm = 0
    };

    //Calculate Hybrid ARM Term/*
    var HybridTerm;
    if (lnIntOnlyEndDate == undefined && armLnRateResetDate != undefined 
        && lnHyARMInd == 'Yes' 
        && (lnPmtEffAmortTerm - lnEvEffTerm > 0)) { 
        HybridTerm = XDate(XDate(lnAmortAccrStDate).getFullYear(), XDate(lnAmortAccrStDate).getMonth(), 1).diffMonths(XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1)) 
    } else { 
        HybridTerm = 0 
    };
    
    //Calculate Loan Payment
    var lnPayment = getLoanPayment(lnBorrowerNoteRate / 12, paymentTerm, (lnPmtEffUPBAmt - lnPrincForbBalAmt))
    //IFERROR(DATEDIF(EOMONTH(E5,-1)+1,EOMONTH(lnMaturityDate,-1)+1,"M"),0)    
    // if (lnHyARMInd == 'Yes') {
    //   var lnPayment = getLoanPayment(lnBorrowerNoteRate / 12, paymentTerm - Math.max(0,XDate(XDate(lnAmortAccrStDate).getFullYear(), XDate(lnAmortAccrStDate).getMonth(), 1).diffMonths(XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1))), (lnPmtEffUPBAmt - lnPrincForbBalAmt))
    // } else {
    //   var lnPayment = getLoanPayment(lnBorrowerNoteRate / 12, paymentTerm, (lnPmtEffUPBAmt - lnPrincForbBalAmt))
    // };
    
    try {
        amortizationTerm =  XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1).diffMonths(XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1))
    } catch(err) {
        amortizationTerm = 0
    }
    
    var remTerm = amortizationTerm

    //LoanForwardBalance1
    var LoanForwardBalance1;
    if (lnRateResetDate1 == undefined) {
        LoanForwardBalance1 = ""
    } else {

        if (XDate(lnPmtEffUPBDate) <= XDate(lnRateResetDate1)) {

            var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
            var EndofMonthResetDateTemp = XDate(XDate(lnRateResetDate1).getFullYear(), XDate(lnRateResetDate1).getMonth(), 1)

            LoanForwardBalance1 = (lnPmtEffUPBAmt - lnPrincForbBalAmt) * ((Math.pow((1 + lnBorrowerNoteRate / 12), paymentTerm))
                - (Math.pow((1 + lnBorrowerNoteRate / 12), EndofMonthUPBTemp.diffMonths(EndofMonthResetDateTemp))))
                / ((Math.pow((1 + lnBorrowerNoteRate / 12), paymentTerm)) - 1) + lnPrincForbBalAmt
        }
        else {
            LoanForwardBalance1 = UPB
        }
    }

    //LoanForwardPayment1 PART 2 REQUIRES UPDATE - RASHAD
    var LoanForwardPayment1;
    if (lnRateResetDate1 == undefined) {
        LoanForwardPayment1 = ""
    } else {
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        var EndofMonthResetDateTemp = XDate(XDate(lnRateResetDate1).getFullYear(), XDate(lnRateResetDate1).getMonth(), 1)
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)

        if (XDate(lnPmtEffUPBDate) < XDate(periodDate)) {
            var NPVar = paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDateTemp)
            LoanForwardPayment1 = getLoanPayment(lnFwdBorrNoteRate1 / 12, NPVar, (LoanForwardBalance1 - lnPrincForbBalAmt))
        } else {
            var NPVar = EndofMonthResetDateTemp.diffMonths(LoanMaturityDateTemp)
            LoanForwardPayment1 = getLoanPayment(lnFwdBorrNoteRate1 / 12, NPVar, (LoanForwardBalance1 - lnPrincForbBalAmt))
        }

    }
    //Loan Forward Balance 2
    var LoanForwardBalance2;
    if (lnRateResetDate2 == undefined) {
        LoanForwardBalance2 = ""
    }
    else {

        //31
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        //53
        var EndofMonthResetDateTemp = XDate(XDate(lnRateResetDate1).getFullYear(), XDate(lnRateResetDate1).getMonth(), 1)
        //34
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)
        //60
        var EndofMonthResetDate2Temp = XDate(XDate(lnRateResetDate2).getFullYear(), XDate(lnRateResetDate2).getMonth(), 1)
            
        LoanForwardBalance2 = (LoanForwardBalance1 - lnPrincForbBalAmt) *
            ((Math.pow((1 + lnFwdBorrNoteRate1 / 12), Math.min(paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDateTemp), EndofMonthResetDateTemp.diffMonths(LoanMaturityDateTemp))))
            - (Math.pow((1 + lnFwdBorrNoteRate1 / 12), EndofMonthResetDateTemp.diffMonths(EndofMonthResetDate2Temp))))
            / (Math.pow((1 + lnFwdBorrNoteRate1 / 12), Math.min(paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDateTemp), EndofMonthResetDateTemp.diffMonths(LoanMaturityDateTemp))) - 1) + lnPrincForbBalAmt
    }

    var LoanForwardPayment2;
    if (lnRateResetDate2 == undefined){
        LoanForwardPayment2 = ""
    }
    else{
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        var EndofMonthResetDate2Temp = XDate(XDate(lnRateResetDate2).getFullYear(), XDate(lnRateResetDate2).getMonth(), 1)
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)

        if (XDate(lnPmtEffUPBDate) < XDate(periodDate)) {
            var NPVar = paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate2Temp)
            LoanForwardPayment2 = getLoanPayment(lnFwdBorrNoteRate2 / 12, NPVar, (LoanForwardBalance2 - lnPrincForbBalAmt))
        } else {
            var NPVar = EndofMonthResetDate2Temp.diffMonths(LoanMaturityDateTemp)
            LoanForwardPayment2 = getLoanPayment(lnFwdBorrNoteRate2 / 12, NPVar, (LoanForwardBalance2 - lnPrincForbBalAmt))
        }
    }

    //Loan Forward Balance 3
    var LoanForwardBalance3;
    if (lnRateResetDate3 == undefined) {
        LoanForwardBalance3 = ""
    }
    else {

        //31
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        //53
        var EndofMonthResetDateTemp = XDate(XDate(lnRateResetDate1).getFullYear(), XDate(lnRateResetDate1).getMonth(), 1)
        //34
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)
        //60
        var EndofMonthResetDate2Temp = XDate(XDate(lnRateResetDate2).getFullYear(), XDate(lnRateResetDate2).getMonth(), 1)
        //113
        var EndofMonthResetDate3Temp = XDate(XDate(lnRateResetDate3).getFullYear(), XDate(lnRateResetDate3).getMonth(), 1)

        LoanForwardBalance3 = (LoanForwardBalance2 - lnPrincForbBalAmt) *
            ((Math.pow((1 + lnFwdBorrNoteRate2 / 12), Math.min(paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate2Temp), EndofMonthResetDate2Temp.diffMonths(LoanMaturityDateTemp))))
                - (Math.pow((1 + lnFwdBorrNoteRate2 / 12), EndofMonthResetDate2Temp.diffMonths(EndofMonthResetDate3Temp))))
            / (Math.pow((1 + lnFwdBorrNoteRate2 / 12), Math.min(paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate2Temp), EndofMonthResetDate2Temp.diffMonths(LoanMaturityDateTemp))) - 1) + lnPrincForbBalAmt
    }

    //loan forward payment 3
    var LoanForwardPayment3;
    if (lnRateResetDate3 == undefined) {
        LoanForwardPayment3 = ""
    }
    else {
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        var EndofMonthResetDate3Temp = XDate(XDate(lnRateResetDate3).getFullYear(), XDate(lnRateResetDate3).getMonth(), 1)
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)

        if (XDate(lnPmtEffUPBDate) < XDate(periodDate)) {
            var NPVar = paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate3Temp)
            LoanForwardPayment3 = getLoanPayment(lnFwdBorrNoteRate3 / 12, NPVar, (LoanForwardBalance3 - lnPrincForbBalAmt))
        } else {
            var NPVar = EndofMonthResetDate3Temp.diffMonths(LoanMaturityDateTemp)
            LoanForwardPayment3 = getLoanPayment(lnFwdBorrNoteRate3 / 12, NPVar, (LoanForwardBalance3 - lnPrincForbBalAmt))
        }
    }
    //LoanForwardBalance4
    var LoanForwardBalance4;
    if (lnRateResetDate4 == undefined) {
        LoanForwardBalance4 = ""
    }
    else {

        //31
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        //53
        var EndofMonthResetDateTemp = XDate(XDate(lnRateResetDate1).getFullYear(), XDate(lnRateResetDate1).getMonth(), 1)
        //34
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)
        //60
        var EndofMonthResetDate2Temp = XDate(XDate(lnRateResetDate2).getFullYear(), XDate(lnRateResetDate2).getMonth(), 1)
        //113
        var EndofMonthResetDate3Temp = XDate(XDate(lnRateResetDate3).getFullYear(), XDate(lnRateResetDate3).getMonth(), 1)
        //120
        var EndofMonthResetDate4Temp = XDate(XDate(lnRateResetDate4).getFullYear(), XDate(lnRateResetDate4).getMonth(), 1)

        LoanForwardBalance4 = (LoanForwardBalance3 - lnPrincForbBalAmt) *
            ((Math.pow((1 + lnFwdBorrNoteRate3 / 12), Math.min(paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate3Temp), EndofMonthResetDate3Temp.diffMonths(LoanMaturityDateTemp))))
                - (Math.pow((1 + lnFwdBorrNoteRate3 / 12), EndofMonthResetDate3Temp.diffMonths(EndofMonthResetDate4Temp))))
            / (Math.pow((1 + lnFwdBorrNoteRate3 / 12), Math.min(paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate3Temp), EndofMonthResetDate3Temp.diffMonths(LoanMaturityDateTemp))) - 1) + lnPrincForbBalAmt
    }

    //LoanForwardPayment4
    var LoanForwardPayment4;
    if (lnRateResetDate4 == undefined) {
        LoanForwardPayment4 = ""
    }
    else {
        var EndofMonthUPBTemp = XDate(XDate(lnPmtEffUPBDate).getFullYear(), XDate(lnPmtEffUPBDate).getMonth(), 1)
        var EndofMonthResetDate4Temp = XDate(XDate(lnRateResetDate4).getFullYear(), XDate(lnRateResetDate4).getMonth(), 1)
        var LoanMaturityDateTemp = XDate(XDate(lnMaturityDate).getFullYear(), XDate(lnMaturityDate).getMonth(), 1)

        if (XDate(lnPmtEffUPBDate) < XDate(periodDate)) {
            var NPVar = paymentTerm - EndofMonthUPBTemp.diffMonths(EndofMonthResetDate3Temp)
            LoanForwardPayment4 = getLoanPayment(lnFwdBorrNoteRate4 / 12, NPVar, (LoanForwardBalance4 - lnPrincForbBalAmt))
        } else {
            var NPVar = EndofMonthResetDate4Temp.diffMonths(LoanMaturityDateTemp)
            LoanForwardPayment4 = getLoanPayment(lnFwdBorrNoteRate4 / 12, NPVar, (LoanForwardBalance4 - lnPrincForbBalAmt))
        }
    }


    //Error Checking
    switch(eventType) {
        case "SETUP":
        case "IMPUTEDPRINCIPAL":
            partialMonthIntFactor = Math.min((XDate(XDate(periodOneDate).getFullYear(), XDate(periodOneDate).getMonth(), 1).diffDays(lnAmortAccrStDate) * -1) / 
            XDate(XDate(lnAmortAccrStDate).getFullYear(), XDate(lnAmortAccrStDate).getMonth()+1, 1).addDays(-1).getDate(),1)

            //partialMonthIntFactor = Math.min((XDate(XDate(periodOneDate).getFullYear(), XDate(periodOneDate).getMonth(), 1).diffDays(lnAmortAccrStDate) * -1) / 
            //XDate(XDate(periodOneDate).getFullYear(), XDate(periodOneDate).getMonth()+1, 1).addDays(-1).getDate(),1)
            break;
        // case "IMPUTEDPRINCIPAL":
        //     partialMonthIntFactor = 1
        //     break;
        case "PROC":
            if (effYieldFromSetUp == undefined || typeof effYieldFromSetUp != "number") {
                return "ERROR. Event Type is 'PROC' and a valid IRR was not included in the call."
            };

            //Set default partialMonthIntFactor for 'PROC''
            partialMonthIntFactor = 1
            break;
        default:
            return "ERROR. '" + eventType + "' is an invalid eventType."
    };
    
    //Calculations
    var getBaloonFlag = function() {
        if (lnEvEffTerm != lnPmtEffAmortTerm) {
            if ((lnPmtEffAmortTerm - lnEvEffTerm) == period) {
                return 1
            } else {
                return 0
            }
        } else {
            return 0
        }
    };
    var getintOnlyFlag = function() {
        if (lnIntOnlyEndDate != undefined) {
            if (XDate(lnIntOnlyEndDate) >= XDate(periodDate)) {
                return 1
            } else {
                return 0
            }
        } else {
            return 0
        }
    };
    var gethybridARMFlag = function() {
        if (lnHyARMInd == 'Yes' || lnHyARMInd == 'Y') {

            if (armLnRateResetDate == undefined || (XDate(periodDate) > XDate(armLnRateResetDate))) {
                return 1
            } else {    
                //hybridARMFlag here is t-1            
                if (hybridARMFlag == 1) {
                    return 1
                } else {
                    return 0
                };
            };
     
        } else {
            return 0
        };
    };

    var getGrossInterest = function() {
        if (period == 1) {
            return Math.max((myCashFlowsArray[period-1].endingBalance - lnPrincForbBalAmt) * borrowerRate/12,0) * partialMonthIntFactor
        } else {
            return Math.max((myCashFlowsArray[period-1].endingBalance - lnPrincForbBalAmt) * borrowerRate/12,0)               
        }
    };

    var getborrowerRate = function () {
        if (hybridARMFlag == 1) {
            return armLnFwdBorrowerNoteRate
        } else {
            if (lnRateResetDate4 != undefined && XDate(periodDate) > XDate(lnRateResetDate4)) {
                return lnFwdBorrNoteRate4
            } else {
                if (lnRateResetDate3 != undefined && XDate(periodDate) > XDate(lnRateResetDate3)) {
                    return lnFwdBorrNoteRate3
                } else {
                    if (lnRateResetDate2 != undefined && XDate(periodDate) > XDate(lnRateResetDate2)) {
                        return lnFwdBorrNoteRate2
                    } else {
                        if (lnRateResetDate1 != undefined && XDate(periodDate) > XDate(lnRateResetDate1)) {
                            return lnFwdBorrNoteRate1
                        } else {
                            return lnBorrowerNoteRate
                        };
                    };
                };
            };
        };
    };
    var getPassThruRate = function () {

        if (hybridARMFlag == 1) {
            return armLnFwdFNMAAccrRate
        } else {
            if (lnRateResetDate4 != undefined && XDate(periodDate) > XDate(lnRateResetDate4)) {
                return lnFwdFNMAAccrualRate4
            } else {
                if (lnRateResetDate3 != undefined && XDate(periodDate) > XDate(lnRateResetDate3)) {
                    return lnFwdFNMAAccrualRate3
                } else {
                    if (lnRateResetDate2 != undefined && XDate(periodDate) > XDate(lnRateResetDate2)) {
                        return lnFwdFNMAAccrualRate2
                    } else {
                        if (lnRateResetDate1 != undefined && XDate(periodDate) > XDate(lnRateResetDate1)) {
                            return lnFwdFNMAAccrualRate1
                        } else {
                            return lnFNMAAccrualRate
                        };
                    };
                };
            };
        };
    };

    var getborrowerPmt = function () {

        if (baloonFlag == 1 || partialMonthIntFactor == 1) {
            if (remTerm == 1 || myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt -
                myCashFlowsArray[period - 1].principal < 0) {
                return Math.max(0, (myCashFlowsArray[period - 1].endingBalance + ((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12)))
            } else {
                if (remTerm == 0) {
                    return 0
                } else {
                    if (intOnlyFlag == 1 || XDate(periodDate) < XDate(lnFstInsDueDate)) {
                        return (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12
                    } else {
                        if ((lnIntOnlyEndDate != undefined && XDate(lnIntOnlyEndDate) < XDate(periodDate)) || hybridARMFlag == 1) {
                            if (lnPmtEffAmortTerm - lnEvEffTerm > 0) {
                                return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12),
                                    //Initial
                                    //getLoanPayment(borrowerRate / 12, lnPmtEffAmortTerm - period + 1 - (IntOnlyTerm * hybridARMFlag), (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt)))
                                    getLoanPayment(borrowerRate / 12, lnPmtEffAmortTerm - period + 1 - HybridTerm - (IntOnlyTerm * hybridARMFlag), (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt)))

                            } else {
                                return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12),
                                    getLoanPayment(borrowerRate / 12, remTerm + (lnPmtEffAmortTerm - lnEvEffTerm) - (IntOnlyTerm * hybridARMFlag), (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt)))
                            }
                        } else {
                            if (lnRateResetDate4 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate4)) {
                                return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment4)
                            } else {
                                if (lnRateResetDate3 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate3)) {
                                    return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment3)
                                } else {
                                    if (lnRateResetDate2 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate2)) {
                                        return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment2)
                                    } else {
                                        if (lnRateResetDate1 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate1)) {
                                            return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment1)
                                        } else {
                                            return Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), lnPayment)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

            }
        } else {
            if (remTerm == 1 || (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt - myCashFlowsArray[period - 1].principal) < 0) {
                return grossInterest + (Math.max(0, (myCashFlowsArray[period - 1].endingBalance + ((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12)))) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
            } else {
                if (remTerm == 0) {
                    return grossInterest + 0 - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                } else {
                    if (intOnlyFlag == 1) {
                        return grossInterest + ((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                    } else {
                        if ((lnIntOnlyEndDate != undefined && XDate(lnIntOnlyEndDate) < XDate(periodDate)) || (hybridARMFlag == 1)) {
                            if (lnPmtEffAmortTerm - lnEvEffTerm > 0) {
                                return grossInterest + Math.min(((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12)), getLoanPayment(borrowerRate / 12, lnPmtEffAmortTerm - period + 1 - HybridTerm - (IntOnlyTerm * hybridARMFlag), (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt))) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                            } else {
                                return grossInterest + Math.min(((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12)), getLoanPayment(borrowerRate / 12, remTerm + (lnPmtEffAmortTerm - lnEvEffTerm) - (IntOnlyTerm * hybridARMFlag), (myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt))) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                            }
                        } else {
                            if (lnRateResetDate4 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate4)) {
                                return grossInterest + (Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment4)) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                            } else {
                                if (lnRateResetDate3 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate3)) {
                                    return grossInterest + (Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment3)) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                                } else {
                                    if (lnRateResetDate2 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate2)) {
                                        return grossInterest + (Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment2)) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                                    } else {
                                        if (lnRateResetDate1 != undefined && XDate(XDate(periodDate).getFullYear(), XDate(periodDate).getMonth(), 1) > XDate(lnRateResetDate1)) {
                                            return grossInterest + (Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), LoanForwardPayment1)) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                                        } else {
                                            return grossInterest + (Math.min((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * (1 + myCashFlowsArray[period - 1].borrowerRate / 12), lnPayment)) - Math.max((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt) * borrowerRate / 12, 0)
                                        }

                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    };


    
    var getPrincipal = function() {
        if (XDate(periodDate) < XDate(lnFstInsDueDate)) {
            return 0
        }
        if ((remTerm == 1) || ((myCashFlowsArray[period - 1].endingBalance - lnPrincForbBalAmt - borrowerPmt + grossInterest) < 0.001)) {
            return myCashFlowsArray[period - 1].endingBalance
        } else {
            return borrowerPmt - grossInterest
        }
    };
    
    var getEndingBalance = function() {
        if (period == 1 && remTerm == 1) {
            return myCashFlowsArray[period-1].endingBalance
        } else {
            return myCashFlowsArray[period-1].endingBalance - principal
        }
    };
    var getPassThruInterest = function() {
        if (period == 1) {
            return Math.max(((myCashFlowsArray[period-1].endingBalance - lnPrincForbBalAmt) * passThruRate / 12) * partialMonthIntFactor,0)
        } else {
            return Math.max(((myCashFlowsArray[period-1].endingBalance - lnPrincForbBalAmt) * passThruRate / 12),0)
        }
    };
    var getCarryValue = function() {
        if (myCashFlowsArray.length > 1) {
            for (var j = 2; j < myCashFlowsArray.length; j++) {
                NPV += myCashFlowsArray[j].totalCashFlows/Math.pow((1+effYieldFromSetUp),j - 1);
            };
            return NPV
        } else {
            return 0            
        };
    };
    var getUnamortizedBasis = function (period) {
        if (lnSimpleContrAmortInd == "Y") {
            return myCashFlowsArray[period - 1].unamortizedBasis + (effYieldFromSetUp * (myCashFlowsArray[period - 1].endingBalance + myCashFlowsArray[period - 1].unamortizedBasis) -
                (myCashFlowsArray[period].passThruRate / 12 * myCashFlowsArray[period - 1].endingBalance))
        } else {
            if (lnAmortAccrEndDate == undefined) {
                if (taxGaap == 'TAX' && (lnTaxSigModInd == 'Y' || lnTaxSigModInd == 'Yes')) {
                    return myCashFlowsArray[period].carryValue - myCashFlowsArray[period].endingBalance
                }
                else {
                    if ((taxGaap == "TAX" || (taxGaap == "GAAP" && (lnProdType == "Fixed Rate" || (lnStepUpDownTypeCode == 1 || lnStepUpDownTypeCode == 'Step Up')))) &&
                        myCashFlowsArray[period - 1].unamortizedBasis / (myCashFlowsArray[period].carryValue - myCashFlowsArray[period].endingBalance) <= 0) {
                        return 0
                    }
                    else {
                        if ((taxGaap == "TAX" || (taxGaap == "GAAP" && ((lnProdType == "Fixed Rate" && (initialCostBasis > 0 || lnPrincForbBalAmt == 0 || lnPrincForbBalAmt == '')) || (lnStepUpDownTypeCode == 1 || lnStepUpDownTypeCode == 'Step Up')))) &&
                            (myCashFlowsArray[period].carryValue - myCashFlowsArray[period].endingBalance) / myCashFlowsArray[period - 1].unamortizedBasis >= 1) {
                            return myCashFlowsArray[period - 1].unamortizedBasis
                        }
                        else {
                            if (taxGaap == "GAAP" && (lnStepUpDownTypeCode == 2 || lnStepUpDownTypeCode == 'Step Down') &&
                                myCashFlowsArray[period - 1].carryValue < myCashFlowsArray[period - 1].endingBalance &&
                                myCashFlowsArray[period - 1].unamortizedBasis / (myCashFlowsArray[period].carryValue - myCashFlowsArray[period].endingBalance) <= 0) {
                                return myCashFlowsArray[period - 1].unamortizedBasis
                            } else {
                                return myCashFlowsArray[period].carryValue - myCashFlowsArray[period].endingBalance
                            }
                        }
                    }
                }
            } else {
                if ((myCashFlowsArray[period - 1].npvEndDate - myCashFlowsArray[period - 1].endingBalance) / myCashFlowsArray[period - 1].unamortizedBasis >= 1) {
                    return myCashFlowsArray[period - 1].unamortizedBasis
                }
                else {
                    return myCashFlowsArray[period - 1].npvEndDate - myCashFlowsArray[period - 1].endingBalance
                }
            }
        }
    };


    var getNPVEndDate = function(period) {
        
        npvEndDate = 0

        //Set days = 0 if the date is null
        var dayOfLnAmortAccrEndDate;
        if (lnAmortAccrEndDate == undefined) {
            dayOfLnAmortAccrEndDate = 0
        } else {
            dayOfLnAmortAccrEndDate = XDate(lnAmortAccrEndDate).getDate()
        };
        
        switch (period) {
            case 0: 
                npvEndDate = (myCashFlowsArray[1].principal + (myCashFlowsArray[1].passThruInterest * (31 - dayOfLnAmortAccrEndDate) / 31)) / 
                               Math.pow(1 + effYieldFromSetUp,((31 - dayOfLnAmortAccrEndDate) / 31))

                for (var period=2; period <= myCashFlowsArray.length - 1; period++) { 
                    npvEndDate += (myCashFlowsArray[period].principal + myCashFlowsArray[period].passThruInterest) / Math.pow(1 + effYieldFromSetUp,((31 - dayOfLnAmortAccrEndDate) / 31) + period -1)
                }
                break;
            case 1:
                npvEndDate = (myCashFlowsArray[period].principal + (myCashFlowsArray[period].passThruInterest * (31 - dayOfLnAmortAccrEndDate) / 31)) / 
                            Math.pow(1 + effYieldFromSetUp,((31 - dayOfLnAmortAccrEndDate) / 31))
                break;
            default:
                npvEndDate = (myCashFlowsArray[period].principal + myCashFlowsArray[period].passThruInterest) / Math.pow(1 + effYieldFromSetUp,((31 - dayOfLnAmortAccrEndDate) / 31) + period -1)

        };
        return npvEndDate
    };
        
    var getWal = function(period){
        var myWAL = 0
            
        switch (period) {
            case 0: 
                for (var period=1; period < myCashFlowsArray.length - 1; period++) { 
                    myWAL += (myCashFlowsArray[period].principal / myCashFlowsArray[0].endingBalance * period)
                }
                break;
            default:
                myWAL += (myCashFlowsArray[period].principal / myCashFlowsArray[0].endingBalance * period)

            };
        return myWAL  
    };

    var getAmortizationLiq = function(){
      
        try {
            //myTempCalc = ((myCashFlowsArray[0].endingBalance - LoanUnpaidPrincipalBalanceAmount) / (myCashFlowsArray[0].endingBalance * myCashFlowsArray[0].unamortizedBasisLiq)) * -1
            myTempCalc = (((myCashFlowsArray[0].endingBalance - priorUPB) / priorUPB) * myCashFlowsArray[0].unamortizedBasisLiq);
        } catch(err) {
            myTempCalc = 0
        }
        //return myTempCalc   
        if (Number.isFinite(myTempCalc)) {
            //return myTempCalc
            if (Math.abs(myCashFlowsArray[0].unamortizedBasisLiq) < 1) {
                return myCashFlowsArray[0].unamortizedBasisLiq * -1
            } else {
                return myTempCalc
            }
        } else {
            return 0
        }
    };
    
    var getAmortizationSL = function(){
        //IF(endingBalance(P-1) > 0 ,- Unamortized Basis (SL)(P-1) / IF( taxGaap = "TAX",remTerm,MIN(36,remTerm)),0)
        if (myCashFlowsArray[0].endingBalance > 0) {
            if (taxGaap == "TAX") {
                mySLRemTerm = myCashFlowsArray[1].remTerm
            } else {
                mySLRemTerm = Math.min(36,myCashFlowsArray[1].remTerm)
            } 
        
            try {
                mySLAmortization = myCashFlowsArray[0].unamortizedBasisSL * -1 / mySLRemTerm
            } catch(err) {
                mySLAmortization = 0
            }

            return mySLAmortization
        }     
    };

    var getAmortizationIOI = function(){
        myTotalGrossInterest = 0
        for (var j=0; j<myCashFlowsArray.length; j++) {
            myTotalGrossInterest += myCashFlowsArray[j].grossInterest;
        };
      
        try {
            myTempCalc = ((myCashFlowsArray[0].grossInterest/myTotalGrossInterest)*myCashFlowsArray[0].unamortizedBasisIOI)
        } catch(err) {
            myTempCalc = 0
        }
    return myTempCalc  
    };

    //Push Base period (e.g. period 0 to cash flows object)
    myCashFlowsArray.push({period: period, 
                      periodDate: periodDate,
                      endingBalance: UPB,
                      principal: 0,
                      borrowerRate: 0,
                      totalCashFlows: totalCashFlows,
                      carryValue: carryValue,
                      unamortizedBasis: unamortizedBasis,
                      unamortizedBasisLiq: unamortizedBasisLiq,
                      unamortizedBasisSL: unamortizedBasisSL,
                      unamortizedBasisIOI: unamortizedBasisIOI
                    })

    netCashFlows.push({totalCashFlows: totalCashFlows})                  

    //Calculate and push all periods other than 0
    for (var i=1; i < amortizationTerm + 1; i++) {

        //Cashflows and Amortization Object
        periodDate = XDate(periodDate).addMonths(1).toLocaleDateString()
        period ++
        baloonFlag = getBaloonFlag()
        intOnlyFlag = getintOnlyFlag()
        hybridARMFlag = gethybridARMFlag()
        borrowerRate = getborrowerRate()
        passThruRate = getPassThruRate()
        grossInterest = getGrossInterest()
        borrowerPmt = getborrowerPmt()
        passThruInterest = getPassThruInterest()
        principal = getPrincipal()
        endingBalance = getEndingBalance()
        totalCashFlows = principal + passThruInterest       
        

        myCashFlowsArray.push({
            period: period, 
            periodDate: periodDate, 
            baloonFlag: baloonFlag, 
            intOnlyFlag: intOnlyFlag, 
            hybridARMFlag: hybridARMFlag, 
            remTerm: remTerm, 
            borrowerRate: borrowerRate, 
            passThruRate: passThruRate,
            borrowerPmt: borrowerPmt,
            grossInterest: grossInterest,
            passThruInterest: passThruInterest,
            principal: principal,
            endingBalance: endingBalance,
            totalCashFlows: totalCashFlows})  
        remTerm --        
    };
    
    // Log Cash Flows (For Testing Purposes Only)          

    //If eventType = 'SETUP'. Return IRR and stop processing
    if (eventType == "SETUP") {
        if (lstBusEventProc == "Loan Readd") {
            return effYieldFromSetUp
        } else {
            if (modCancellationWithNoRequestPriorToMod == "Y" || modCancellationWithNoRequestPriorToMod == "Yes") {
                return null
            } else {
                return round(IRRCalc(myCashFlowsArray,partialMonthIntFactor),10)
            }
        }
    };

    if (eventType == "IMPUTEDPRINCIPAL") {
        if (myCashFlowsArray.length > 1) {
            for (var j = 1; j < myCashFlowsArray.length; j++) {
                NPV += myCashFlowsArray[j].totalCashFlows / Math.pow((1 + effYieldFromSetUp), j);
            };
            NPV = round(NPV,2)
            return NPV
        } else {
            return 0
        };
    };

    //if eventType = 'PROC', get the amortization response values.

    //Effective Yield Method
    myCashFlowsArray[0].npvEndDate = getNPVEndDate(0)
    for (let i = 1; i < myCashFlowsArray.length; i++) {
        let currCarryValue = 0;
        let power = 1;
        for (let j = i + 1; j < myCashFlowsArray.length; j++) {
            currCarryValue += myCashFlowsArray[j].totalCashFlows / Math.pow((1 + effYieldFromSetUp), power);
            power++;
        }
        myCashFlowsArray[i].carryValue = currCarryValue;
    }

    // Flag to determine if a sign switch happens for unam amount
    let overAmFlag = 'N';
    for (let i = 1; i < myCashFlowsArray.length; i++) {
        const prevSign = Math.sign(round(myCashFlowsArray[i - 1].carryValue - myCashFlowsArray[i - 1].endingBalance, 2));
        const currSign = Math.sign(round(myCashFlowsArray[i].carryValue - myCashFlowsArray[i].endingBalance, 2));

        if ((prevSign * currSign) < 0) {
            overAmFlag = 'Y';
            break;
        }
    }

    myCashFlowsArray[1].intIncome = myCashFlowsArray[0].carryValue * effYieldFromSetUp

    // *** Rashad to update code below ***
    // let noAmortizationFlag = 'N';
    // if (taxGaap == "GAAP" && lnProdType == "Fixed Rate" && initialCostBasis > 0 && overAmFlag == 'Y') {
    //     myCashFlowsArray[1].unamortizedBasis = unamortizedBasis
    //     myCashFlowsArray[1].amortization = 0
    //     myCashFlowsArray[1].amortizationFactor = 0
    //     noAmortizationFlag = 'Y'
    // } else {
        myCashFlowsArray[1].unamortizedBasis = getUnamortizedBasis(1)
        myCashFlowsArray[1].amortization = myCashFlowsArray[1].unamortizedBasis - myCashFlowsArray[0].unamortizedBasis
        myCashFlowsArray[1].amortizationFactor = myCashFlowsArray[1].amortization / myCashFlowsArray[0].unamortizedBasis
    // }



    //Liq Amortization Method >>> (lnActualAmortMethodTypeCd != "Contractual" && lnActualAmortMethodTypeCd != "Constant Yield")
    myCashFlowsArray[1].amortizationLiq = getAmortizationLiq()
    myCashFlowsArray[1].amortizationFactorLiq = myCashFlowsArray[1].amortizationLiq / myCashFlowsArray[0].unamortizedBasisLiq
    //myCashFlowsArray[1].unamortizedBasisLiq = myCashFlowsArray[0].unamortizedBasisLiq - myCashFlowsArray[1].amortizationFactorLiq
    myCashFlowsArray[1].unamortizedBasisLiq = myCashFlowsArray[0].unamortizedBasisLiq + myCashFlowsArray[1].amortizationLiq
    
    //Straigt Line Amortization Method
    myCashFlowsArray[1].amortizationSL = getAmortizationSL()
    myCashFlowsArray[1].amortizationFactorSL = myCashFlowsArray[1].amortizationSL / myCashFlowsArray[0].unamortizedBasisSL
    myCashFlowsArray[1].unamortizedBasisSL = myCashFlowsArray[0].unamortizedBasisSL - myCashFlowsArray[1].amortizationFactorSL

    //IOI Amortization Method
    myCashFlowsArray[1].amortizationIOI = getAmortizationIOI()
    myCashFlowsArray[1].amortizationFactorIOI = myCashFlowsArray[1].amortizationIOI / myCashFlowsArray[0].unamortizedBasisIOI
    myCashFlowsArray[1].unamortizedBasisIOI = myCashFlowsArray[0].unamortizedBasisIOI - myCashFlowsArray[1].amortizationFactorIOI

    //The following section produces an amResponse as a string that can be read from the front end.
    amResponse += "{"    

    switch(lnActualAmortMethodTypeCd) {
        case "Contractual":
        case "Constant Yield":
            amResponse += "Loan Amortization Amount: " + round(myCashFlowsArray[1].amortization,2) + ","
            amResponse += "Loan Amortization Factor: " + myCashFlowsArray[1].amortizationFactor + ","
            amResponse += "Loan Unamortized Cost Basis Amount: " + round(myCashFlowsArray[1].unamortizedBasis,2) + ","
            break;
        case "Liquidation":
        case "Declining UPB": //See Rashad's email on 12/16/2016 @ 12:08 PM
            amResponse += "Loan Amortization Amount: " + round(myCashFlowsArray[1].amortizationLiq,2) + ","
            amResponse += "Loan Amortization Factor: " + myCashFlowsArray[1].amortizationFactorLiq + ","
            amResponse += "Loan Unamortized Cost Basis Amount: " + round(myCashFlowsArray[1].unamortizedBasisLiq,2) + ","
            break;
        case "Straight Line":
            amResponse += "Loan Amortization Amount: " + round(myCashFlowsArray[1].amortizationSL,2) + ","
            amResponse += "Loan Amortization Factor: " + myCashFlowsArray[1].amortizationFactorSL + ","
            amResponse += "Loan Unamortized Cost Basis Amount: " + round(myCashFlowsArray[1].unamortizedBasisSL,2) + ","
            break;
        default:
            //Based on the exel formulas (see "Amortization" in cell B95), if none of the above AM Methods are requested, the model defaults to IOI
            amResponse += "Loan Amortization Amount: " + round(myCashFlowsArray[1].amortizationIOI,2) + ","
            amResponse += "Loan Amortization Factor: " + myCashFlowsArray[1].amortizationFactorIOI + ","
            amResponse += "Loan Unamortized Cost Basis Amount: " + round(myCashFlowsArray[1].unamortizedBasisIOI,2) + ","
            return amResponse
    };

    // if (noAmortizationFlag = 'Y') {
    //     amResponse += "Loan Processed Amortization Method Type Code: " + "No Amortization" + ","
    // } else {
        amResponse += "Loan Processed Amortization Method Type Code: " + lnActualAmortMethodTypeCd + ","
    // }

    amResponse += "Loan Weighted Average Life: " + round(getWal(0),0) + ","
    amResponse += "Loan Amortization Carrying Amount: " + round(myCashFlowsArray[1].carryValue,2) + ","

    switch(lnActualAmortMethodTypeCd) {
        case "Contractual":
        case "Constant Yield":
            myProjectedPrincipalStPd = 2
            break;
        default:
            myProjectedPrincipalStPd = 1
    };
    
    for (var j=myProjectedPrincipalStPd; j<myCashFlowsArray.length; j++) {
        myProjectedPrincipalAmt += myCashFlowsArray[j].principal;
    };
    
    amResponse += "Loan Projected Unpaid Principal Balance Amount: " + round(myProjectedPrincipalAmt,2)

    amResponse += "}";
    
    return amResponse;

  
};

function getLoanPayment(rate, numPeriods, loanAmount) {
    if (rate != 0 ) {
        return loanAmount * rate * (Math.pow(1 + rate, numPeriods)) / (Math.pow(1 + rate, numPeriods) - 1);
    } else {
        return loanAmount / numPeriods;
    }
};

function IRRCalc(cashFlowsCollection,partialMonthIntFactor) {
    var counter = 0;
    var min = -1.0;
    var max = 1.0;
    var precision = 0.000001;
    var maxIterations = 1000;
    var NPV = .001;
    var myCFs = 0;
    var cfPresentFlag = false;
    var guess = (min + max) / 2;
    var myNPV = [];

    if (partialMonthIntFactor == undefined){
        partialMonthIntFactor = 0;
    };
    
    while(Math.abs(NPV) > precision && counter < maxIterations) {
        counter ++;
        guess = (min + max) / 2;
        NPV = 0;
        myNPV = [];
        for (var j=0; j<cashFlowsCollection.length; j++) {
            
            if (j == 0) {
                NPV = cashFlowsCollection[j].totalCashFlows
                myNPV.push({period: j,totalCFs: cashFlowsCollection[j].totalCashFlows,NPV: NPV,powerOf: j ,PMIF: partialMonthIntFactor})
                
            } else {
                myCFs = cashFlowsCollection[j].totalCashFlows/Math.pow((1+guess),j - 1 + partialMonthIntFactor);
                if (myCFs != 0) {cfPresentFlag = true}
                NPV += myCFs
                myNPV.push({period: j,totalCFs: cashFlowsCollection[j].totalCashFlows,NPV: cashFlowsCollection[j].totalCashFlows/Math.pow((1+guess),j - 1 + partialMonthIntFactor),powerOf: j ,PMIF: partialMonthIntFactor})
            };
            
        };
        if(cfPresentFlag == false){
            return 0
        }

        if (NPV > 0) {
            min = guess;
        }
        else {
            max = guess;
        };
    };

    if (counter >= maxIterations) {
        return "Error. Solution Not Found";
    } else {
        //For Testing Purposes
        /*
        for (var j=0; j<cashFlowsCollection.length; j++) {
            console.log (
                "|" +
                myNPV[j].period + "|" + 
                myNPV[j].totalCFs + "|" +
                myNPV[j].NPV + "|" +
                myNPV[j].powerOf + "|" +
                myNPV[j].PMIF) + "|" +
                precision + "|" +
                NPV 
        }    
        */
        //console.log(precision + "|" + NPV)
        return guess;
    } 
};


function round(value, decimals = 0) {
    //return Number(Math.round(value+'e'+decimals)+'e-'+decimals);
    const v = Number(value);
    if (Math.abs(v) < 0.000001) {
        return 0;
    } else {
        const d = Number(decimals);
        const n = Number(Math.round((Math.abs(v) + 0.0000000000001) + 'e+' + d) + 'e-' + d);
        return n ? Math.sign(v) * n : 0;    
    }
}


function ClearEntity(clearedEntity, DataObj) {
    var clearedCount = 0;
    var tempObjArray = Object.getOwnPropertyNames(DataObj);
    for (var y = 0; y < tempObjArray.length; y++) {
        if (clearedEntity == tempObjArray[y]) {
            var tempObjAttribArray = Object.getOwnPropertyNames(DataObj[tempObjArray[y]]["P"]);
            for (var z = 0; z < tempObjAttribArray.length; z++) {
                if (!DataObj[tempObjArray[y]]["compound"]) {
                    if (DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["DataType"] == "numeric") {
                        DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"] = 0;
                    } else {
                        DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"] = "";
                    }
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Dirty"] = false;
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Process"] = "";
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Rule Group"] = "";
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Rule"] = "";

                } else {
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"] = [];
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Dirty"] = false;
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Process"] = "";
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Rule Group"] = "";
                    DataObj[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Rule"] = "";
                }
            }
            clearedCount++;
        }
    }
    return clearedCount;
}

function calculate(num1, num2, operator) {
    var num1 = parseFloat(num1);

    if (isNaN(num1)) {
        throw Error('First parameter invalid. Must be a number.');
    }

    var num2 = parseFloat(num2);

    if (isNaN(num2)) {
        throw Error('Second parameter invalid. Must be a number.');
    }

    var operator = operator.trim();

    if (!/^\+$|^\-$|^\*$|^\/$/.test(operator)) {
        throw Error('Third parameter invalid. Valid are + | - | * | /');
    }

    var calculations = {
        '+': (numb1, numb2) => numb1 + numb2,
        '-': (numb1, numb2) => numb1 - numb2,
        '*': (numb1, numb2) => numb1 * numb2,
        '/': (numb1, numb2) => numb1 / numb2
    }

    return calculations[operator](num1, num2);
}

function CompoundExpr(valueLabel, DataObj) {

    valueLabel = updateNonCompoundValues(DataObj, valueLabel)

    var valueLabel_incoming = valueLabel;


    var preserveCondition = "";

    valueLabel = valueLabel.trim();

    if (valueLabel.length > valueLabel.lastIndexOf(")") + 1) {
        preserveCondition = valueLabel.substring(valueLabel.lastIndexOf(")") + 1, valueLabel.length);
        valueLabel = valueLabel.substring(0, valueLabel.lastIndexOf(")") + 1);
    }

    var splitFunc = valueLabel.split(",");

    var funcExpr = splitFunc[0];
    var funcCond = splitFunc[1];

    var tempArray = funcExpr.split("(");
    var funcLabel = tempArray[0];
    funcExpr = funcExpr.replace(funcLabel + "(", "");

    funcCond = funcCond.substring(0, (funcCond.length - 1));
    var exprArray = [];
    var condArray = [];


    var readFunctions = "SUMIF,SUM,COUNTIF,COUNT,SELECT,SELECTIF";
    var writeFunctions = "ADDTO,UPDATETO,UPDATETOIF,DELETEFROM,DELETEFROMIF";
    var valueLabel_outgoing = "";

    if (readFunctions.indexOf(funcLabel) > -1) {

        valueLabel_outgoing = eval(processFunctionCompoundRead(DataObj, funcLabel, funcExpr, funcCond, valueLabel_incoming, valueLabel) + preserveCondition);

    } else {

        if (writeFunctions.indexOf(funcLabel) > -1) {

            valueLabel_outgoing = eval(processFunctionCompoundWrite(DataObj, funcLabel, funcExpr, funcCond, valueLabel_incoming));

        } else {
            valueLabel_outgoing = valueLabel_incoming
        }

    }
    return valueLabel_outgoing;

}

function updateNonCompoundValues(RuleData, valueLabel) {

    var tempObjArray = Object.getOwnPropertyNames(RuleData);

    //Update values from Non compound entities
    for (var y = 0; y < tempObjArray.length; y++) {
        if (!RuleData[tempObjArray[y]]["compound"] && valueLabel.indexOf(tempObjArray[y]) > -1) {
            var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);
            for (var z = 0; z < tempObjAttribArray.length; z++) {
                while (valueLabel.indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']") > -1) {
                    if (RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["DataType"] != "date") {
                        valueLabel = valueLabel.replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"]);
                    } else {
                        valueLabel = valueLabel.replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", "'" + RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"] + "'");

                    }
                }
            }
        }
    }
    return valueLabel;
}


function processFunctionCompoundRead(RuleData, funcLabel, funcExpr, funcCond, valueLabel_incoming, valueLabel) {

    var exprArray = [];
    var condArray = [];


    var found = false;

    var tempObjArray = Object.getOwnPropertyNames(RuleData);


    for (var y = 0; y < tempObjArray.length; y++) {

        if (RuleData[tempObjArray[y]]["compound"] && valueLabel.indexOf(tempObjArray[y]) > -1) {

            var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);

            for (var cj = 0; cj < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[0]]["Value"].length; cj++) {
                exprArray.push(funcExpr);
                condArray.push(funcCond);
            }

            for (var z = 0; z < tempObjAttribArray.length; z++) {

                if (valueLabel.indexOf("Data[") > -1 && valueLabel.indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']") > -1) {
                    found = true;
                    for (var cjx = 0; cjx < condArray.length; cjx++) {
                        while (exprArray[cjx].indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']") > -1 ||
                            condArray[cjx].indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']") > -1) {
                            if (RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["DataType"] != "date") {
                                exprArray[cjx] = exprArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"][cjx]);
                                condArray[cjx] = condArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"][cjx]);
                            } else {
                                exprArray[cjx] = exprArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"][cjx]);
                                condArray[cjx] = condArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"][cjx]);

                            }
                        }
                        valueLabel = valueLabel.replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']", "0");
                    }
                }
                if (valueLabel.indexOf("Data[") == -1) {
                    z = tempObjAttribArray.length;
                    y = tempObjArray.length
                }
            }
        }

    }

    if (found) {
        var valueLabel_outgoing = "";
        for (var cjx = 0; cjx < condArray.length; cjx++) {
            try {
                switch (funcLabel) {
                    case "SUMIF":
                        if (eval(condArray[cjx])) {
                            if (cjx == 0 || valueLabel_outgoing.length == 0) {
                                valueLabel_outgoing = valueLabel_outgoing + exprArray[cjx]
                            } else {
                                valueLabel_outgoing = valueLabel_outgoing + " + " + exprArray[cjx]
                            }
                        }
                        break;
                    case "SUM":
                        if (cjx == 0 || valueLabel_outgoing.length == 0) {
                            valueLabel_outgoing = valueLabel_outgoing + exprArray[cjx]
                        } else {
                            valueLabel_outgoing = valueLabel_outgoing + " + " + exprArray[cjx]
                        }
                        break;
                    case "COUNTIF":
                        if (eval(condArray[cjx])) {
                            if (cjx == 0 || valueLabel_outgoing.length == 0) {
                                valueLabel_outgoing = valueLabel_outgoing + "1"
                            } else {
                                valueLabel_outgoing = valueLabel_outgoing + " + " + "1"
                            }
                        }
                        break;
                    case "COUNT":
                        if (cjx == 0 || valueLabel_outgoing.length == 0) {
                            valueLabel_outgoing = valueLabel_outgoing + "1"
                        } else {
                            valueLabel_outgoing = valueLabel_outgoing + " + " + "1"
                        }
                        break;
                    case "SELECTIF":
                        if (eval(condArray[cjx])) {
                            if (cjx == 0 || valueLabel_outgoing.length == 0) {
                                valueLabel_outgoing = valueLabel_outgoing + exprArray[cjx]
                            } else {
                                valueLabel_outgoing = valueLabel_outgoing + ";" + exprArray[cjx]
                            }
                        }
                        break;
                    case "SELECT":
                        if (cjx == 0 || valueLabel_outgoing.length == 0) {
                            valueLabel_outgoing = valueLabel_outgoing + exprArray[cjx]
                        } else {
                            valueLabel_outgoing = valueLabel_outgoing + ";" + exprArray[cjx]
                        }
                        break;
                }
            } catch (err) {
                console.log("Error evaluating compound expression: ");
                console.log("  Defined expression: " + valueLabel_incoming);
                console.log("  Action after data substitution: " + valueLabel_outgoing);
            }
        }
        if ("SELECT,SELECTIF".indexOf(funcLabel) > -1) {
            valueLabel_outgoing = valueLabel_outgoing.replace(/'/g, "");
            valueLabel_outgoing = "'" + valueLabel_outgoing + "'";
        } else {
            if (valueLabel_outgoing == "") {
                valueLabel_outgoing = 0
            } else {
                valueLabel_outgoing = eval(valueLabel_outgoing)
            }
        }
        return valueLabel_outgoing;
    } else {
        return valueLabel_incoming;
    }

}

function processFunctionCompoundWrite(RuleData, funcLabel, funcExpr, funcCond, valueLabel_incoming, valueLabel) {
    var tempArray = funcExpr.split("(");
    var entityName = tempArray[1].split(";")[0].replace(/'/g, "");
    var actionName = tempArray[1].split(";")[1];
    var updateExpr = tempArray[2];

    var tempObjArray = Object.getOwnPropertyNames(RuleData);
    var combinedExpr = updateExpr + " " + funcCond


    while (updateExpr.indexOf(")") > -1) {
        updateExpr = updateExpr.replace(")", "");
    }
    var updateArray = updateExpr.split(";");

    var tempObjArray = Object.getOwnPropertyNames(RuleData);
    var valueLabel_outgoing = "";

    //Update values from compound entities
    for (var y = 0; y < tempObjArray.length; y++) {
        if (RuleData[tempObjArray[y]]["compound"] && entityName.indexOf(tempObjArray[y]) > -1) {
            var found = true;
            var valueLabel_outgoing = "";
            var in_valueLabel_outgoing = valueLabel_outgoing;
            try {
                switch (funcLabel) {
                    case "ADDTO":
                        var pushArray = [];
                        var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);


                        for (var ck = 0; ck < updateArray.length; ck++) {
                            var updateLabel = updateArray[ck].split("=")[0].trim();
                            var updateValue = updateArray[ck].split("=")[1].trim();

                            for (var z = 0; z < tempObjAttribArray.length; z++) {
                                if (updateLabel.indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[z] + "']['Value']") > -1) {
                                    RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"].push(updateValue);
                                }
                            }
                        }



                        valueLabel_outgoing = "1";

                        if (in_valueLabel_outgoing != valueLabel_outgoing) {
                            //RuleData[ci].dirty = true;                                                
                        }
                        break;

                    case "UPDATETO":

                        var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);

                        for (var cj = 0; cj < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[0]]["Value"].length; cj++) {

                            for (var ck = 0; ck < updateArray.length; ck++) {
                                var updateLabel = updateArray[ck].split("=")[0].trim();
                                var updateValue = updateArray[ck].split("=")[1].trim();

                                for (var z = 0; z < tempObjAttribArray.length; z++) {
                                    if (updateLabel.indexOf(tempObjAttribArray[z]) > -1) {
                                        RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"] = [];
                                        for (var zz = 0; zz < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"].length; zz++) {
                                            RuleData[tempObjArray[y]]["P"][tempObjAttribArray[z]]["Value"].push(updateValue);
                                            if (zz == 0 || valueLabel_outgoing.length == 0) {
                                                valueLabel_outgoing = valueLabel_outgoing + "1"
                                            } else {
                                                valueLabel_outgoing = valueLabel_outgoing + " + " + "1"
                                            }
                                        }
                                    }
                                }
                            }

                        }

                        if (in_valueLabel_outgoing != valueLabel_outgoing) {
                            //RuleData[ci].dirty = true;                                                
                        }
                        break;

                    case "UPDATETOIF":

                        var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);
                        var condArray = [];

                        for (var cj = 0; cj < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[0]]["Value"].length; cj++) {
                            condArray.push(funcCond);
                        }
                        var strCond = funcCond;

                        for (var cj = 0; cj < tempObjAttribArray.length; cj++) {
                            while (strCond.indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']") > -1) {
                                strCond = strCond.replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']", "0");
                                for (var cjx = 0; cjx < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"].length; cjx++) {
                                    if (RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["DataType"] != "numeric") {
                                        condArray[cjx] = condArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']", '"' + RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"][cjx] + '"');
                                    } else {
                                        condArray[cjx] = condArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"][cjx]);
                                    }
                                }

                            }
                        }
                        for (var cj = 0; cj < tempObjAttribArray.length; cj++) {

                            for (var ck = 0; ck < updateArray.length; ck++) {
                                var updateLabel = updateArray[ck].split("=")[0].trim();
                                var updateValue = updateArray[ck].split("=")[1].trim();

                                if (updateLabel.indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']") > -1) {

                                    for (var cjx = 0; cjx < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"].length; cjx++) {

                                        if (eval(condArray[cjx])) {
                                            RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"][cjx] = updateValue;
                                            if (cjx == 0 || valueLabel_outgoing.length == 0) {
                                                valueLabel_outgoing = valueLabel_outgoing + "1"
                                            } else {
                                                valueLabel_outgoing = valueLabel_outgoing + " + " + "1"
                                            }

                                        }
                                    }

                                }

                            }

                        }

                        if (in_valueLabel_outgoing != valueLabel_outgoing) {
                            //RuleData[ci].dirty = true;                                                
                        }
                        break;

                    case "DELETEFROM":

                        var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);

                        for (var cj = 0; cj < tempObjAttribArray.length; cj++) {
                            RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"] = []
                            if (cjx == 0 || valueLabel_outgoing.length == 0) {
                                valueLabel_outgoing = valueLabel_outgoing + "1"
                            } else {
                                valueLabel_outgoing = valueLabel_outgoing + " + " + "1"
                            }

                        }

                        if (in_valueLabel_outgoing != valueLabel_outgoing) {
                            //RuleData[ci].dirty = true;                                                
                        }
                        break;

                    case "DELETEFROMIF":

                        var tempObjAttribArray = Object.getOwnPropertyNames(RuleData[tempObjArray[y]]["P"]);
                        var condArray = [];
                        for (var cj = 0; cj < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[0]]["Value"].length; cj++) {
                            condArray.push(funcCond);
                        }
                        var strCond = funcCond;

                        for (var cj = 0; cj < tempObjAttribArray.length; cj++) {
                            while (strCond.indexOf("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']") > -1) {
                                strCond = strCond.replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']", "0");
                                for (var cjx = 0; cjx < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"].length; cjx++) {
                                    condArray[cjx] = condArray[cjx].replace("Data['" + tempObjArray[y] + "']['P']['" + tempObjAttribArray[cj] + "']['Value']", RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"][cjx]);
                                }

                            }
                        }
                        for (var cj = 0; cj < tempObjAttribArray.length; cj++) {

                            for (var cjx = 0; cjx < RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"].length; cjx++) {

                                if (eval(condArray[cjx])) {
                                    RuleData[tempObjArray[y]]["P"][tempObjAttribArray[cj]]["Value"].splice(cjx, 1);
                                    if (cjx == 0 || valueLabel_outgoing.length == 0) {
                                        valueLabel_outgoing = valueLabel_outgoing + "1"
                                    } else {
                                        valueLabel_outgoing = valueLabel_outgoing + " + " + "1"
                                    }

                                }
                            }

                        }

                        if (in_valueLabel_outgoing != valueLabel_outgoing) {
                            //RuleData[ci].dirty = true;                                                
                        }
                        break;

                }
            } catch (err) {
                console.log(err);
                console.log("Error updating compound expression: ");
                console.log("  Defined expression: " + valueLabel_incoming);
            }
            return valueLabel_outgoing;

        }
    }


}


function SELECT(dataArray, condArray) {
    var retStr = "";
    for (var x = 0; x < dataArray.length; x++) {
        retStr += dataArray[x] + ";"
    }
    return retStr;
}

function SUMIF(dataArray, condArray) {
    var retStr = "";
    for (var x = 0; x < dataArray.length; x++) {
        retStr += dataArray[x] + ";"
    }
    return retStr;
}

function isInList(textToBeFound, findIn, delimiter) {
    //Error Trap 1 - Nothing to evaluate (e.g. textToBeFound is undefined or "")
    if (textToBeFound == "" || textToBeFound == undefined) {
        return false
    };

    //Error Trap 2 - findIn is non text (e.g. numeric). No array is created 
    //the function evaluates if textToBeFound == findIn without splitting 
    //findIn into an array.

    if (typeof (findIn) != "string") {
        if (textToBeFound == findIn) {
            stringFound = true
        } else {
            stringFound = false
        }
        return stringFound
    };

    //No errors were found. Continue to evaluate
    //Declare function's boolean result and assign a default value of false.
    //This value would be returned when the "textToBeFound" is not found.
    var stringFound = false

    //Assign default delimiter (e.g. ",") when no delimiter is specified
    if (delimiter == "" || delimiter == undefined) {
        delimiter = ","
    };

    //Declare array and asign values to it from the "findIn" string
    var myArray = findIn.split(delimiter)

    //Loop trhough the array values and compare the 
    //"textToBeFound" against each value in the array. 
    //The stringFound boolean's value is changed to 
    //true if the "textToBeFound" equals any of the 
    //array values.
    for (var i = 0; i < myArray.length; i++) {
        //Set stringFound = true if the textToBeFound is found 
        //in myArray
        if (textToBeFound == myArray[i]) {
            stringFound = true
        }
    }

    return stringFound
};

function contains(text, list, delimiter) {
    //Error Trap 1 - Nothing to evaluate (e.g. textToBeFound is undefined or "")
    if (text == "" || text == undefined) {
        return false
    };

    if (list == "" || list == undefined) {
        return false
    };


    //No errors were found. Continue to evaluate
    //Declare function's boolean result and assign a default value of false.
    //This value would be returned when the "textToBeFound" is not found.
    var stringFound = false

    //Assign default delimiter (e.g. ",") when no delimiter is specified
    if (delimiter == "" || delimiter == undefined) {
        delimiter = ","
    };

    //Declare array and asign values to it from the "findIn" string
    var myArray = list.split(delimiter)

    //Loop trhough the array values and compare the 
    //"textToBeFound" against each value in the array. 
    //The stringFound boolean's value is changed to 
    //true if the "textToBeFound" equals any of the 
    //array values.
    for (var i = 0; i < myArray.length; i++) {
        //Set stringFound = true if the textToBeFound is found 
        //in myArray
        if (text.indexOf(myArray[i]) > -1) {

            stringFound = true;
            i = myArray.length;
        }
    }

    return stringFound
};


function listInList(listItemsToBeFound, findInList, delimiter) {
    //Error Trap 1 - Nothing to evaluate (e.g. listItemsToBeFound is undefined or "")
    if (listItemsToBeFound == "" || listItemsToBeFound == undefined) {
        return false
    };
    if (findInList == "" || findInList == undefined) {
        return false
    };

    //No errors were found. Continue to evaluate

    //Assign default delimiter (e.g. ",") when no delimiter is specified
    if (delimiter == "" || delimiter == undefined) {
        delimiter = ","
    };

    //Declare array and asign values to it from the "findInList" string
    var myItemsToBeFoundArray = listItemsToBeFound.split(delimiter)
    var myfindInArray = findInList.split(delimiter)

    //Loop trhough the myItemsToBeFoundArray values and compare against each of the items in the the myfindInArray
    for (var a = 0; a < myItemsToBeFoundArray.length; a++) {
        for (var b = 0; b < myfindInArray.length; b++) {
            //Set stringFound = true if the listItemsToBeFound is found 
            //in myfindInArray
            if (myItemsToBeFoundArray[a] == myfindInArray[b]) {
                return true
            }
        }
    };

    return false
};

module.exports = {
    cashFlowsEngine,
    round,
    ClearEntity,
    contains,
    isInList,
    listInList,
    CompoundExpr
};