//© 2022 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
//Confidential information, distribution is restricted and only permissible subject to KPMG Approval.
"use strict";
var XDate = require("./xdate.min.js");
var Loan_CostBasis_Activity_Type = require('./Loan_CostBasis_Activity_Type.json');
var CostBasis_Activity_Journal_Map = require('./CostBasis_Activity_Journal_Map.json');
var Activity_Journal_Map = require('./Activity_Journal_Map.json');
var JE_DRCN_MAPG =  require('./JE_DRCN_MAPG.json');
var LoanTaxesandInsuranceStateAverageRateReference = require('./LoanTaxesandInsuranceStateAverageRateReference.json');

function PushActivity(DataObj, name, type, eventname, process) {
    if (DataObj[type]["P"][name]["Dirty"] && Math.abs(DataObj[type]["P"][name]["Value"]) >= 0.005)  {
        DataObj["Consolidated Activities"]["P"]["Event"]["Value"].push(eventname);
        DataObj["Consolidated Activities"]["P"]["Event"]["Dirty"] = true; 

//        DataObj["Consolidated Activities"]["P"]["APP"]["Value"].push(DataObj[type]["P"][name]["Process"]);
        DataObj["Consolidated Activities"]["P"]["APP"]["Value"].push(process);
        DataObj["Consolidated Activities"]["P"]["APP"]["Dirty"] = true; 

        DataObj["Consolidated Activities"]["P"]["Activity"]["Value"].push(name);
        DataObj["Consolidated Activities"]["P"]["Activity"]["Dirty"] = true; 

        if (type == 'Activity Forward' || type == 'Activity Reverse' || type == 'Cost Basis Activity Reverse') {

            var sAcctPer = DataObj["Financial Instrument Payload"]["P"]["Accounting Period Identifier"]["Value"].toString();
            var sYear = sAcctPer.substring(0, 4);
            var sMonth = sAcctPer.substring(4, 6);
            var sDay = "01";
            var sDate = sYear + "/" + sMonth + "/" + sDay;
            var NextAcctPer = Number(XDate(sDate).addMonths(1).toString("yyyyMM"));

            if (type == 'Activity Forward') {
                DataObj["Consolidated Activities"]["P"]["Amount"]["Value"].push(DataObj[type]["P"][name]["Value"]);
                DataObj["Consolidated Activities"]["P"]["Amount"]["Dirty"] = true; 
                
                DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Value"].push(NextAcctPer.toString());
                DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Dirty"] = true; 

            } else {  

                //Need to push 2 sets of activitiies, one in current period one in next period.

                DataObj["Consolidated Activities"]["P"]["Event"]["Value"].push(eventname);
                DataObj["Consolidated Activities"]["P"]["Event"]["Dirty"] = true; 

                //DataObj["Consolidated Activities"]["P"]["APP"]["Value"].push(DataObj[type]["P"][name]["Process"]);
                DataObj["Consolidated Activities"]["P"]["APP"]["Value"].push(process);                
                DataObj["Consolidated Activities"]["P"]["APP"]["Dirty"] = true; 

                DataObj["Consolidated Activities"]["P"]["Activity"]["Value"].push(name);
                DataObj["Consolidated Activities"]["P"]["Activity"]["Dirty"] = true; 


                DataObj["Consolidated Activities"]["P"]["Amount"]["Value"].push(DataObj[type]["P"][name]["Value"]);
                DataObj["Consolidated Activities"]["P"]["Amount"]["Dirty"] = true; 
                
                DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Value"].push(sAcctPer);
                DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Dirty"] = true; 



                DataObj["Consolidated Activities"]["P"]["Amount"]["Value"].push(DataObj[type]["P"][name]["Value"] * -1);
                DataObj["Consolidated Activities"]["P"]["Amount"]["Dirty"] = true; 
                
                DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Value"].push(NextAcctPer.toString());
                DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Dirty"] = true; 

            }

        } else {

            DataObj["Consolidated Activities"]["P"]["Amount"]["Value"].push(DataObj[type]["P"][name]["Value"]);
            DataObj["Consolidated Activities"]["P"]["Amount"]["Dirty"] = true; 
            
            DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Value"].push(DataObj["Financial Instrument Payload"]["P"]["Accounting Period Identifier"]["Value"].toString());
            DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Dirty"] = true; 
        }

    }
}
function GenerateActivities(DataObj, eventname) {
    var generatedCount = 0;
    return generatedCount;
 }

function GenerateJournals(DataObj, eventname) {
    var generatedCount = 0;
    for (var y=0;y<DataObj["Consolidated Activities"]["P"]["Amount"]["Value"].length;y++) {
        DataObj["Consolidated Journals and Characteristics"]["P"]["Event"]["Value"].push(eventname)
        DataObj["Consolidated Journals and Characteristics"]["P"]["Event"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["APP"]["Value"].push(DataObj["Consolidated Activities"]["P"]["APP"]["Value"][y])
        DataObj["Consolidated Journals and Characteristics"]["P"]["APP"]["Dirty"] = true;


        var tmp1 = DataObj["Consolidated Activities"]["P"]["Activity"]["Value"][y].trim();
        var JE_item = "";
        var JE_itemType = "";
        var TypeOfActivity =""; 
        var gaapTax = "";
        var tempJE_item = "";
        if (tmp1.indexOf(":") > -1) {
            TypeOfActivity = "CostBasisActivity"
            JE_item = tmp1.split(":")[0]; //e.g. JE_Item = "Original Cost Basis "
            tempJE_item = tmp1.split(":")[0];
            var Incoming_JE_item = tmp1.split(":")[0];            
            for (var CBTypeCnt=0;CBTypeCnt<Loan_CostBasis_Activity_Type.data.length;CBTypeCnt++) {
                if (JE_item == Loan_CostBasis_Activity_Type.data[CBTypeCnt].key) {
                    JE_item = Loan_CostBasis_Activity_Type.data[CBTypeCnt].value;
                    CBTypeCnt=Loan_CostBasis_Activity_Type.data.length;
                }
            }
            var tmp2 = tmp1.split(":")[1]
            if (tmp2.indexOf("GAAP") > -1) {
                JE_itemType = tmp2.split("GAAP")[0].trim(); //e.g. JE_itemType = "CBA Asset Amount GAAP".split("GAAP")[0].trim() -> "CBA Asset Amount"
                gaapTax = "GAAP";
            } else {
                JE_itemType = tmp2.split("TAX")[0].trim();
                gaapTax = "TAX";
            }
            var Adjusted_JE_itemType = JE_itemType.replace("Amount","").trim();  

        } else {
            TypeOfActivity = "Activity"
            var tmp1 = tmp1.replace("GAAP","").trim()
            tmp1 = tmp1.replace("TAX","").trim()            
            JE_item = tmp1;
            if (tmp1.indexOf("Delinquent/Prepaid") > -1) {
                JE_itemType = DataObj["Loan Payment Detail"]["P"]["Loan Payment Status"]["Value"];
            } else {
                if (tmp1.indexOf("Loan Mark-to-Market Fair Value Option Adjustment Amount") > -1) {
                    if (DataObj["Consolidated Activities"]["P"]["Amount"]["Value"][y] >= 0) {
                        JE_itemType = "MTM FVO Asset";                         
                    } else {
                        JE_itemType = "MTM FVO Liability";                         
                    }
                }
            }
        }

        var nAmt = DataObj["Consolidated Activities"]["P"]["Amount"]["Value"][y]
        var sDirType = ""
        for (var jeDrcn=0;jeDrcn<JE_DRCN_MAPG.data.length;jeDrcn++) {
             if (TypeOfActivity == "Activity") {
                 if (JE_DRCN_MAPG.data[jeDrcn].JE_ITM_DESC == JE_item) {
                     sDirType = JE_DRCN_MAPG.data[jeDrcn].JRNL_DRCN_TYP_DESC 
                     jeDrcn = JE_DRCN_MAPG.data.length
                 }
             } else {
                // if (JE_DRCN_MAPG[jeDrcn].JE_ITM_DESC == JE_item && JE_DRCN_MAPG[jeDrcn].JE_ITM_TYP_DESC == JE_itemType) {
                if (JE_DRCN_MAPG.data[jeDrcn].JE_ITM_DESC == tempJE_item && JE_DRCN_MAPG.data[jeDrcn].JE_ITM_TYP_DESC == Adjusted_JE_itemType) {
                    sDirType = JE_DRCN_MAPG.data[jeDrcn].JRNL_DRCN_TYP_DESC 
                    jeDrcn = JE_DRCN_MAPG.data.length
                }
             }         
        }

        if (sDirType == "Normal") {
            if (nAmt < 0) {
              nAmt = nAmt * -1
              sDirType = "Reversal"
            }
         } else {
              if (sDirType == "Reversal") {
                  if (nAmt >=0) {
                      sDirType = "Reversal"
                  } else {
                      nAmt = nAmt * -1;
                      sDirType = "Normal";               
                  }
              }
        }

        const actgPeriodId = String(DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Value"][y] || '');
        const jrnlActgDate = actgPeriodId ? new XDate(actgPeriodId.substring(0, 4), actgPeriodId.substring(4, 6), 0).toString('MM/dd/yyyy') : '';

        DataObj["Consolidated Journals and Characteristics"]["P"]["Amount"]["Value"].push(nAmt);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Amount"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Currency Type"]["Value"].push('US Dollar');
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Currency Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Entry Item"]["Value"].push(JE_item);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Entry Item"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Entry Item Type"]["Value"].push(JE_itemType); 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Entry Item Type"]["Dirty"] = true; 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Accounting Date"]["Value"].push(jrnlActgDate); 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Accounting Date"]["Dirty"] = true; 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Direction Type"]["Value"].push(sDirType); 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Direction Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal GL Transfer Indicator"]["Value"].push('Y'); 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal GL Transfer Indicator"]["Dirty"] = true; 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Reversal Date"]["Value"].push('');
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Reversal Date"]["Dirty"] = true; 
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Transfer Date"]["Value"].push(jrnlActgDate);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Transfer Date"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Type"]["Value"].push('');
        DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accconting Balance Type"]["Value"].push('');
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accconting Balance Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Cost Basis Balance Type"]["Value"].push('');
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Cost Basis Balance Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Accounting Period Identifier"]["Value"].push(DataObj["Consolidated Activities"]["P"]["Accounting Period Identifier"]["Value"][y]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Accounting Period Identifier"]["Dirty"] = true;

        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accounting Intent Type"]["Value"].push(DataObj["Loan Accounting"]["P"]["Loan Accounting Intent Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Consolidation Indicator"]["Value"].push(DataObj["Loan Accounting"]["P"]["Loan Consolidation Indicator"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan FVO Indicator"]["Value"].push(DataObj["Loan Accounting"]["P"]["Loan FVO Indicator"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan SOP 03-3 Eligibility Date"]["Value"].push(DataObj["Loan Accounting"]["P"]["Loan SOP 03-3 Eligibility Date"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan TCCA Eligibility Indicator"]["Value"].push(DataObj["Loan Accounting"]["P"]["Loan TCCA Eligibility Indicator"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accrual Status"]["Value"].push(DataObj["Loan Accrual Status"]["P"]["Loan Accrual Status"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Amortization Schedule Type"]["Value"].push(DataObj["Loan Business"]["P"]["Loan Amortization Schedule Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Sale Type"]["Value"].push(DataObj["Loan Business"]["P"]["Loan Sale Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Remittance Type"]["Value"].push(DataObj["Loan Business"]["P"]["Loan Remittance Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan MSR Indicator"]["Value"].push(DataObj["Loan Business"]["P"]["Loan MSR Indicator"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Liquidation Type"]["Value"].push(DataObj["Loan Business"]["P"]["Loan Liquidation Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Business Segment Type"]["Value"].push(DataObj["Loan"]["P"]["Loan Business Segment Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Manufactured Housing Indicator"]["Value"].push(DataObj["Loan Pass Through"]["P"]["Loan Manufactured Housing Indicator"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Lien Priority Type"]["Value"].push(DataObj["Loan Pass Through"]["P"]["Loan Lien Priority Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Mortgage Type"]["Value"].push(DataObj["Loan Business"]["P"]["Loan Mortgage Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Product Type"]["Value"].push(DataObj["Loan Business"]["P"]["Loan Product Type"]["Value"]);
        DataObj["Consolidated Journals and Characteristics"]["P"]["Fannie Mae Conservatorship Indicator"]["Value"].push(DataObj["Prior Period Values"]["P"]["Fannie Mae Conservatorship Indicator"]["Value"]);

        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accounting Intent Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Consolidation Indicator"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan FVO Indicator"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan SOP 03-3 Eligibility Date"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan TCCA Eligibility Indicator"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accrual Status"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Amortization Schedule Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Sale Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Remittance Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan MSR Indicator"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Liquidation Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Business Segment Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Manufactured Housing Indicator"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Lien Priority Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Mortgage Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Product Type"]["Dirty"] = true;
        DataObj["Consolidated Journals and Characteristics"]["P"]["Fannie Mae Conservatorship Indicator"]["Dirty"] = true;
        
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan TCCA Eligibility Override Indicator"].push(DataObj["Loan Accounting"]["P"]["Loan TCCA Eligibility Override Indicator"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Fannie Mae Region"].push(DataObj["Loan Business"]["P"]["Fannie Mae Region"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Redelivered Long Term Standby Commitment Indicator"].push(DataObj["Loan Business"]["P"]["Loan Redelivered Long Term Standby Commitment Indicator"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Status Type"].push(DataObj["Loan Business"]["P"]["Loan Status Type"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Trader Intent Type"].push(DataObj["Loan Business"]["P"]["Loan Trader Intent Type"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Servicer Identifier"].push(DataObj["Loan Business"]["P"]["Servicer Identifier"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Payment Status"].push(DataObj["Loan Payment Detail"]["P"]["Loan Payment Status"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Recovery Type"].push(DataObj["Loan Accrual Status"]["P"]["Loan Recovery Type"]["Value"]);
        //DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Tax Accounting Intent Type"].push(DataObj["Loan Accounting"]["P"]["Loan Tax Accounting Intent Type"]["Value"]);

        if (TypeOfActivity == "Activity") {

            for (var mapCnt=0;mapCnt< Activity_Journal_Map.data.length;mapCnt++) {
                if (Activity_Journal_Map.data[mapCnt].FINS_BUS_EVNT_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Event"]["Value"][y]) {
                    var stopme = true;
                }
                if (Activity_Journal_Map.data[mapCnt].FINS_BUS_EVNT_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Event"]["Value"][y] &&
                    Activity_Journal_Map.data[mapCnt].LN_ACTG_EVNT_TYP_DESC.replace(/[^a-z0-9]+/gi, "").toUpperCase() ==  DataObj["Consolidated Journals and Characteristics"]["P"]["APP"]["Value"][y].replace(/[^a-z0-9]+/gi, "").toUpperCase() &&
                    Activity_Journal_Map.data[mapCnt].LN_ACTG_ACVY_TYP_DESC.toUpperCase() == JE_item.toUpperCase() &&
                    (Activity_Journal_Map.data[mapCnt].LN_ACCRL_STAT_CD == null || Activity_Journal_Map.data[mapCnt].LN_ACCRL_STAT_CD == DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accrual Status"]["Value"][y]) &&
                    (Activity_Journal_Map.data[mapCnt].LN_RMTT_TYP_DESC == null || Activity_Journal_Map.data[mapCnt].LN_RMTT_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Remittance Type"]["Value"][y]) &&
                    (Activity_Journal_Map.data[mapCnt].LN_SLE_TYP_DESC == null || Activity_Journal_Map.data[mapCnt].LN_SLE_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Sale Type"]["Value"][y]) &&
                    (Activity_Journal_Map.data[mapCnt].LN_MDFC_IND == null) &&
                    (Activity_Journal_Map.data[mapCnt].LN_CSLDN_IND == null || (DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Consolidation Indicator"]["Value"][y].indexOf(Activity_Journal_Map.data[mapCnt].LN_CSLDN_IND) > -1))) {

                    DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Type"]["Value"][y] = Activity_Journal_Map.data[mapCnt].JRNL_TYP_DESC;
                    DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accconting Balance Type"]["Value"][y] = Activity_Journal_Map.data[mapCnt].LN_ACTG_BAL_TYP_DESC;
                    DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Type"]["Dirty"] = true;
                    DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accconting Balance Type"]["Dirty"] = true;
                    mapCnt = Activity_Journal_Map.data.length;                 
                }
            }
        } else {
            for (var mapCnt=0;mapCnt< CostBasis_Activity_Journal_Map.data.length;mapCnt++) {
                if (CostBasis_Activity_Journal_Map.data[mapCnt].FINS_BUS_EVNT_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Event"]["Value"][y]) {
                    var stopme = true;
                }
                if (CostBasis_Activity_Journal_Map.data[mapCnt].FINS_BUS_EVNT_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Event"]["Value"][y] &&
                    CostBasis_Activity_Journal_Map.data[mapCnt].LN_ACTG_EVNT_TYP_DESC.replace(/[^a-z0-9]+/gi, "").toUpperCase() == DataObj["Consolidated Journals and Characteristics"]["P"]["APP"]["Value"][y].replace(/[^a-z0-9]+/gi, "").toUpperCase() &&
                    CostBasis_Activity_Journal_Map.data[mapCnt].LN_COST_BAS_ACVY_TYP_DESC == Incoming_JE_item &&
                    CostBasis_Activity_Journal_Map.data[mapCnt].LN_COST_BAS_TYP_DESC == Adjusted_JE_itemType &&                      
                    (CostBasis_Activity_Journal_Map.data[mapCnt].LN_ACCRL_STAT_CD == null || CostBasis_Activity_Journal_Map.data[mapCnt].LN_ACCRL_STAT_CD == DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accrual Status"]["Value"][y] ) &&
                    (CostBasis_Activity_Journal_Map.data[mapCnt].LN_RMTT_TYP_DESC == null || CostBasis_Activity_Journal_Map.data[mapCnt].LN_RMTT_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Remittance Type"]["Value"][y] ) &&
                    (CostBasis_Activity_Journal_Map.data[mapCnt].LN_SLE_TYP_DESC == null || CostBasis_Activity_Journal_Map.data[mapCnt].LN_SLE_TYP_DESC == DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Sale Type"]["Value"][y]) &&
                    (CostBasis_Activity_Journal_Map.data[mapCnt].LN_MDFC_IND == null) &&
                    (CostBasis_Activity_Journal_Map.data[mapCnt].LN_CSLDN_IND == null || (DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Consolidation Indicator"]["Value"][y].indexOf(CostBasis_Activity_Journal_Map.data[mapCnt].LN_CSLDN_IND) > -1)) &&
                    CostBasis_Activity_Journal_Map.data[mapCnt].JRNL_TYP_DESC == gaapTax) {
                    
                    DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Type"]["Value"][y] = CostBasis_Activity_Journal_Map.data[mapCnt].JRNL_TYP_DESC;    
                    DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accconting Balance Type"]["Value"][y] = CostBasis_Activity_Journal_Map.data[mapCnt].LN_COST_BAS_BAL_TYP_DESC;

                    DataObj["Consolidated Journals and Characteristics"]["P"]["Journal Type"]["Dirty"] = true;
                    DataObj["Consolidated Journals and Characteristics"]["P"]["Loan Accconting Balance Type"]["Dirty"] = true;

                    mapCnt = CostBasis_Activity_Journal_Map.data.length;                 

                }
            }
        };

        generatedCount++;

   }
   return generatedCount;
}
function GeneratePostings(DataObj, eventname) {
    var generatedCount = 0;
   return generatedCount;
}

function LoadKeyDriverChars(DataObj, eventname) {
    var generatedCount = 0;
   return generatedCount;
}

function SetStateAverageRateInfo(DataObj, eventname) {

    var updCount = 0
    if (DataObj["Loan Accounting"]["P"]["Accounting Period Identifier"]["Value"].toString() !="" && DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Standardized State Type Code"]["Value"] !="") {
        for (var i=0;i<LoanTaxesandInsuranceStateAverageRateReference.data.length;i++) {
            if (DataObj["Loan Accounting"]["P"]["Accounting Period Identifier"]["Value"].toString() == LoanTaxesandInsuranceStateAverageRateReference.data[i]["Accounting Period Identifier"] &&
                DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Standardized State Type Code"]["Value"] == LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Standardized State Type Code"]) {
        
                DataObj["Temp Tax Avg Rate"]["P"]["Loan Mortgage Insurance Average Expense Rate"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Mortgage Insurance Average Expense Rate"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Mortgage Insurance Average Expense Rate"];
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Tax Due First Payment Month Number"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due First Payment Month Number"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due First Payment Month Number"];
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Tax Due Second Payment Month Number"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due Second Payment Month Number"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due Second Payment Month Number"];
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Tax Due Third Payment Month Number"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due Third Payment Month Number"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due Third Payment Month Number"];
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Tax Due Fourth Payment Month Number"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due Fourth Payment Month Number"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Due Fourth Payment Month Number"];
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Property Tax Average Expense Rate"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Average Expense Rate"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Property Tax Average Expense Rate"]; 
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Hazard Insurance Average Expense Rate"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Hazard Insurance Average Expense Rate"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Hazard Insurance Average Expense Rate"];
                updCount++;

                DataObj["Temp Tax Avg Rate"]["P"]["Loan Attorney and Foreclosure Average Expense Rate"]["Value"] = (LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Attorney and Foreclosure Average Expense Rate"] == null) ? 0 : LoanTaxesandInsuranceStateAverageRateReference.data[i]["Loan Attorney and Foreclosure Average Expense Rate"];
                updCount++;

           }
        }
    }
    return String(updCount); 
}


module.exports = {
    PushActivity,
    GenerateActivities,  
    GenerateJournals,
    GeneratePostings,
    LoadKeyDriverChars,
    SetStateAverageRateInfo
};