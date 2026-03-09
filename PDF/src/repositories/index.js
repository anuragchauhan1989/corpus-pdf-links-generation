const {PDFDOCUMENT} = require('../models');

class PDFDOCUMENTS{
    
    async create(data){
        try {
            const response = await PDFDOCUMENT.create(data);
            return response;
        } catch (error) {
             throw new Error(error.message);
        }
    }

    async find(loanAgreementNo){
        try {
            const response = await PDFDOCUMENT.findOne({
                where:{loanAgreementNo}
            }
            );
            return response;
        } catch (error) {
            throw new Error(error.message);
        }
    }
}

module.exports = PDFDOCUMENTS;