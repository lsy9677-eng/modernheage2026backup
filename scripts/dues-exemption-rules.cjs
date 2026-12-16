// Separate from the treasurer-writable roster. Only the owner can add/remove a year marker.
module.exports = (owner,reader) => ({
    '.read': reader,
    '$year': {
        '$id': {
            '.write': `(${owner}) && $year.matches(/^20[0-9]{2}$/) && $id.matches(/^[a-zA-Z0-9_-]{1,60}$/)`,
            '.validate': 'newData.val() == true'
        }
    }
});
